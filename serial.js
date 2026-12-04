"use strict";
class SerialConnection {
  constructor(onLine, onError) {
    this.onLine = onLine;
    this.onError = onError;
    this.running = false;
  }
  async connect() {
    this.port = await navigator.serial.requestPort();
    try {
      await this.port.open({
        baudRate: 9600,
        dataBits: 8,
        stopBits: 1,
        parity: "none",
        flowControl: "none",
      });
      this.writer = this.port.writable.getWriter();
      this.reader = this.port.readable.getReader();
      this.running = true;
      this.task = this.read();
    } catch (e) {
      await this.close();
      throw e;
    }
  }
  async read() {
    let buffer = "";
    try {
      while (this.running) {
        const { value, done } = await this.reader.read();
        if (done) {
          if (this.running) throw Error("Fluxo serial encerrado");
          break;
        }
        for (const byte of value) {
          if (byte === 13) continue;
          if (byte === 10) {
            clearTimeout(this.partial);
            this.onLine(buffer);
            buffer = "";
            continue;
          }
          if (byte < 33 || byte > 126)
            throw Error("Byte não ASCII no protocolo");
          buffer += String.fromCharCode(byte);
          if (buffer.length > 160) throw Error("Resposta acima de 160 bytes");
        }
        clearTimeout(this.partial);
        if (buffer)
          this.partial = setTimeout(
            () => this.onError(Error("Linha incompleta por 500 ms")),
            500,
          );
      }
    } catch (e) {
      if (this.running) queueMicrotask(() => this.onError(e));
    } finally {
      clearTimeout(this.partial);
      this.reader.releaseLock();
    }
  }
  async write(line) {
    if (!this.running) throw Error("Serial fechada");
    await this.writer.write(new TextEncoder().encode(line + "\n"));
  }
  async close() {
    this.running = false;
    clearTimeout(this.partial);
    if (this.reader) await this.reader.cancel().catch(() => {});
    if (this.task) await this.task;
    if (this.writer) {
      try {
        this.writer.releaseLock();
      } catch {}
    }
    if (this.port) await this.port.close().catch(() => {});
    this.port = this.reader = this.writer = this.task = null;
  }
}
