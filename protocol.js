"use strict";
const Protocol = (() => {
  const oneOf = (v, a) => {
    if (!a.includes(v)) throw Error("Valor inválido: " + v);
    return v;
  };
  const integer = (v, min, max) => {
    if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max)
      throw Error("Inteiro inválido");
    return Number(v);
  };
  function parse(line) {
    if (!line || line.length > 160 || /[^\x21-\x7e]/.test(line))
      throw Error("Enquadramento inválido");
    const f = line.split(",");
    if (f.some((x) => !x)) throw Error("Campo vazio");
    const id = integer(f[1] || "", 0, 65535);
    if (f[0] === "R") {
      if (f.length === 3 && f[2] === "OK" && id) return { type: "R", id };
      if (f.length === 4 && f[2] === "ERR")
        return {
          type: "R",
          id,
          error: oneOf(f[3], [
            "LOCAL_ACTIVE",
            "BAD_FRAME",
            "BAD_ID",
            "BAD_CMD",
            "BAD_VALUE",
            "FRAME_TOO_LONG",
          ]),
        };
    }
    if (f[0] === "S" && f.length === 15 && id) {
      if (f[2] !== "1") throw Error("Versão SALA incompatível");
      return {
        type: "S",
        id,
        version: 1,
        uptime: integer(f[3], 0, 4294967295),
        ready: integer(f[4], 0, 1),
        motion: integer(f[5], 0, 1),
        presence: integer(f[6], 0, 1),
        ldr: integer(f[7], 0, 1023),
        ambient: oneOf(f[8], ["DARK", "BRIGHT"]),
        mode: oneOf(f[9], ["AUTO", "ON", "OFF"]),
        output: oneOf(f[10], ["ON", "OFF"]),
        target: oneOf(f[11], ["OPEN", "CLOSED"]),
        moving: oneOf(f[12], ["MOVING", "IDLE"]),
        angle: integer(f[13], 0, 180),
        hold: integer(f[14], 0, 4294967295),
      };
    }
    throw Error("Resposta inválida");
  }
  function command(id, verb) {
    integer(String(id), 1, 65535);
    oneOf(verb, [
      "PING",
      "STATUS",
      "DOOR,OPEN",
      "DOOR,CLOSED",
      "LIGHT,AUTO",
      "LIGHT,ON",
      "LIGHT,OFF",
    ]);
    return `C,${id},${verb}`;
  }
  return { parse, command };
})();
if (typeof module !== "undefined") module.exports = Protocol;
