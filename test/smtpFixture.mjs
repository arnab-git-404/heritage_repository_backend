import net from "node:net";
import { once } from "node:events";

// Local SMTP stand-in: exercises the real Nodemailer client without sending internet email.
export async function smtpFixture() {
  const messages = [];
  const authentications = [];
  const sockets = new Set();
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    socket.setEncoding("utf8");
    socket.write("220 local.test ESMTP ready\r\n");
    let pending = "";
    let data = null;
    let from = "";
    let to = "";
    let loginUser;
    let loginStage = "";
    const authenticate = (username, password) => {
      authentications.push({ username, password });
      socket.write(username === "test-user" && password === "test-password" ? "235 Authentication successful\r\n" : "535 Authentication failed\r\n");
    };
    socket.on("data", chunk => {
      pending += chunk;
      let boundary;
      while ((boundary = pending.indexOf("\r\n")) >= 0) {
        const line = pending.slice(0, boundary);
        pending = pending.slice(boundary + 2);
        if (data !== null) {
          if (line === ".") { messages.push({ from, to, data: data.join("\r\n") }); data = null; socket.write("250 Message accepted\r\n"); }
          else data.push(line.replace(/^\.\./, "."));
        } else if (loginStage === "username") {
          loginUser = Buffer.from(line, "base64").toString(); loginStage = "password"; socket.write("334 UGFzc3dvcmQ6\r\n");
        } else if (loginStage === "password") {
          loginStage = ""; authenticate(loginUser, Buffer.from(line, "base64").toString());
        } else if (/^(EHLO|HELO) /i.test(line)) socket.write("250-local.test\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 1048576\r\n");
        else if (/^AUTH PLAIN /i.test(line)) { const values = Buffer.from(line.slice(11), "base64").toString().split("\0"); authenticate(values.at(-2), values.at(-1)); }
        else if (/^AUTH LOGIN/i.test(line)) { loginStage = "username"; socket.write("334 VXNlcm5hbWU6\r\n"); }
        else if (/^MAIL FROM:/i.test(line)) { from = line.slice(10); socket.write("250 OK\r\n"); }
        else if (/^RCPT TO:/i.test(line)) { to = line.slice(8); socket.write("250 OK\r\n"); }
        else if (line === "DATA") { data = []; socket.write("354 End with a dot\r\n"); }
        else if (line === "QUIT") socket.end("221 Bye\r\n");
        else if (line === "RSET" || line === "NOOP") socket.write("250 OK\r\n");
        else socket.write("502 Command not supported\r\n");
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { port: server.address().port, messages, authentications,
    close: () => new Promise(resolve => { server.close(resolve); for (const socket of sockets) socket.destroy(); }),
  };
}
