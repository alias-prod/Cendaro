module.exports = {
  daemon: true,
  run: [
    { method: "shell.run", params: {
      message: "node scripts/pinokio.mjs start",
      on: [{ event: "/CENDARO_READY (http:\\/\\/127\\.0\\.0\\.1:3210)/", done: true }]
    }},
    { method: "local.set", params: { url: "{{input.event[1]}}" } }
  ]
};
