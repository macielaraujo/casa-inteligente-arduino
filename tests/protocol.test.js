const { test } = require("node:test");
const assert = require("node:assert/strict");
const p = require("../protocol.js");
const status = "S,19,1,65000,1,1,1,238,DARK,AUTO,ON,OPEN,MOVING,22,30";
test("STATUS do guia e comandos absolutos", () => {
  assert.equal(p.parse(status).angle, 22);
  assert.equal(p.command(65535, "DOOR,CLOSED"), "C,65535,DOOR,CLOSED");
  assert.equal(p.parse("R,24,ERR,LOCAL_ACTIVE").error, "LOCAL_ACTIVE");
});
test("rejeita versão, campos, limites e caracteres inválidos", () => {
  for (const line of [
    status.replace("19,1,", "19,2,"),
    status + ",EXTRA",
    status.replace(",238,", ",1024,"),
    status.replace(",22,", ",181,"),
    "R,0,OK",
    "R,65536,OK",
    "R,1,OK\n",
    "R,1,,OK",
    "R,1,OK ",
  ])
    assert.throws(() => p.parse(line), line);
});
test("rejeita pedidos fora do contrato", () => {
  assert.throws(() => p.command(0, "PING"));
  assert.throws(() => p.command(1, "DOOR,TOGGLE"));
});
