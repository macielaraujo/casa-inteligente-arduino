"use strict";
const $ = (id) => document.getElementById(id);
let transport = null,
  pending = null,
  nextId = 1,
  session = "Desconectado",
  busy = false,
  lastAt = 0,
  lastUptime = null,
  poll = null,
  closing = false,
  demo = false;
const controls = [...document.querySelectorAll("[data-command]")];
function log(text) {
  const lines = (
    $("log").textContent +
    "\n" +
    new Date().toLocaleTimeString("pt-BR") +
    "  " +
    text
  )
    .trim()
    .split("\n");
  $("log").textContent = lines.slice(-100).join("\n");
  $("log").scrollTop = $("log").scrollHeight;
}
function notice(text, error = false) {
  $("notice").textContent = text;
  $("notice").classList.toggle("error", error);
}
function refresh() {
  const active = session === "Conectado" || session === "Demonstração";
  controls.forEach(
    (b) => (b.disabled = !active || busy || Date.now() - lastAt > 3000),
  );
  $("connect").disabled = !!transport || closing;
  $("demo").disabled = !!transport || closing;
  $("disconnect").disabled = !transport || closing;
  $("connection").textContent = session;
}
function receive(line) {
  log("RX " + line);
  let response;
  try {
    response = Protocol.parse(line);
  } catch (e) {
    fail(e);
    return;
  }
  if (!pending || response.id !== pending.id) {
    log("Resposta sem correspondência; não confirma pedido.");
    return;
  }
  if (response.error) {
    pending.reject(Error(response.error));
    return;
  }
  if (response.type !== pending.expected) {
    fail(Error("Tipo de resposta não corresponde ao pedido"));
    return;
  }
  pending.resolve(response);
}
function request(verb) {
  if (pending) return Promise.reject(Error("Solicitação já pendente"));
  const id = nextId;
  nextId = (nextId % 65535) + 1;
  return new Promise((resolve, reject) => {
    const finish = (fn) => (value) => {
      clearTimeout(timer);
      pending = null;
      fn(value);
    };
    const timer = setTimeout(
      () =>
        pending?.reject(
          Error("Sem confirmação em 1500 ms. A ação pode ter sido executada."),
        ),
      1500,
    );
    pending = {
      id,
      expected: verb === "STATUS" ? "S" : "R",
      resolve: finish(resolve),
      reject: finish(reject),
    };
    const line = Protocol.command(id, verb);
    log("TX " + line);
    transport.write(line).catch((e) => pending?.reject(e));
  });
}
function render(s) {
  if (lastUptime !== null && s.uptime < lastUptime)
    log(
      "Possível reinício ou volta de millis(): estado relido, sem restaurar comandos.",
    );
  lastUptime = s.uptime;
  lastAt = Date.now();
  $("presence").textContent = s.presence ? "Presença estimada" : "Sem presença";
  $("motion").textContent = s.motion ? "Movimento" : "Sem movimento";
  $("ready").textContent = s.ready
    ? `PIR pronto · permanência ${s.hold} s`
    : "PIR em estabilização";
  $("ambient").textContent = s.ambient === "DARK" ? "Escuro" : "Claro";
  $("ldr").textContent = s.ldr;
  $("mode").textContent = {
    AUTO: "Automático",
    ON: "Ligado manual",
    OFF: "Desligado manual",
  }[s.mode];
  $("output").textContent = s.output === "ON" ? "Luz acesa" : "Luz apagada";
  $("target").textContent =
    s.target === "OPEN" ? "Alvo: aberto" : "Alvo: fechado";
  $("doorMotion").textContent =
    s.moving === "MOVING" ? "Movendo comando" : "Comando concluído";
  $("angle").textContent = s.angle + "°";
  $("doorleaf").style.transform = `perspective(200px) rotateY(${-s.angle}deg)`;
  controls
    .filter((b) => b.dataset.command.startsWith("LIGHT"))
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.command === "LIGHT," + s.mode),
      ),
    );
  $("last").textContent =
    `Último STATUS válido: ${new Date(lastAt).toLocaleTimeString("pt-BR")} · SALA v1 · uptime ${Math.floor(s.uptime / 1000)} s`;
  refresh();
}
async function update() {
  render(await request("STATUS"));
}
async function action(verb) {
  if (busy) return;
  busy = true;
  refresh();
  try {
    await request(verb);
    await update();
    notice(
      demo
        ? "Demonstração: nenhum comando enviado ao Arduino."
        : "Pedido aceito; estado atualizado pelo dispositivo.",
    );
  } catch (e) {
    if (e.message === "LOCAL_ACTIVE") {
      notice(
        "Botão local pressionado. Solte-o antes de comandar a porta.",
        true,
      );
      try {
        await update();
      } catch (err) {
        await fail(err);
      }
    } else await fail(e);
  } finally {
    busy = false;
    refresh();
  }
}
async function disconnect(fault = false) {
  if (closing) return;
  closing = true;
  clearInterval(poll);
  pending?.reject(Error("Sessão encerrada"));
  const old = transport;
  session = fault ? "Falha" : "Desconectado";
  refresh();
  if (old) await old.close();
  transport = null;
  demo = false;
  lastAt = 0;
  lastUptime = null;
  closing = false;
  refresh();
}
async function fail(e) {
  notice(
    e.message + " Reconecte e consulte o estado; comandos não são repetidos.",
    true,
  );
  log("ERRO " + e.message);
  await disconnect(true);
}
function simulator() {
  let mode = "AUTO",
    target = "CLOSED",
    angle = 10,
    start = Date.now();
  return {
    async write(line) {
      const [, id, verb, value] = line.split(",");
      if (verb === "LIGHT") mode = value;
      if (verb === "DOOR") {
        target = value;
        angle = value === "OPEN" ? 90 : 10;
      }
      setTimeout(
        () =>
          receive(
            verb === "STATUS"
              ? `S,${id},1,${Date.now() - start},1,1,1,238,DARK,${mode},${mode === "OFF" ? "OFF" : "ON"},${target},IDLE,${angle},30`
              : `R,${id},OK`,
          ),
        100,
      );
    },
    async close() {},
  };
}
async function connect(simulated) {
  if (transport || closing) return;
  demo = simulated;
  session = "Conectando";
  lastAt = 0;
  transport = simulated ? simulator() : new SerialConnection(receive, fail);
  refresh();
  try {
    if (!simulated) await transport.connect();
    session = "Sincronizando";
    refresh();
    if (!simulated) await new Promise((r) => setTimeout(r, 1800));
    await request("PING");
    await update();
    session = simulated ? "Demonstração" : "Conectado";
    notice(
      simulated
        ? "Demonstração ativa · dados simulados, sem conexão física."
        : "Sessão SALA v1 ativa. Estado do firmware sincronizado.",
    );
    refresh();
    poll = setInterval(async () => {
      if (busy || pending) return;
      busy = true;
      refresh();
      try {
        await update();
      } catch (e) {
        await fail(e);
      } finally {
        busy = false;
        refresh();
      }
    }, 1000);
  } catch (e) {
    await fail(e);
  }
}
$("connect").onclick = () => connect(false);
$("demo").onclick = () => connect(true);
$("disconnect").onclick = async () => {
  await disconnect();
  notice("Sessão encerrada. O controle local continua no Arduino.");
};
controls.forEach((b) => (b.onclick = () => action(b.dataset.command)));
$("clear").onclick = () => {
  $("log").textContent = "";
};
setInterval(refresh, 250);
window.addEventListener("pagehide", () => {
  void disconnect();
});
refresh();
if (!window.isSecureContext || !("serial" in navigator)) {
  $("connect").disabled = true;
  notice(
    "Conexão real requer Chrome de computador em HTTPS ou localhost. A demonstração está disponível.",
    true,
  );
  const original = refresh;
  refresh = () => {
    original();
    $("connect").disabled = true;
  };
}
