module.exports = {
  version: "8.0.0",
  title: "Cendaro ERP",
  description: "Private local Cendaro ERP deployment",
  menu: async (_kernel, info) => {
    if (info.running("start.js")) {
      return [
        { text: "Server logs / Stop", icon: "fa-solid fa-terminal", href: "start.js" },
        ...(info.local("start.js")?.url ? [{ text: "Open ERP", icon: "fa-solid fa-arrow-up-right-from-square", href: info.local("start.js").url, popout: true }] : [])
      ];
    }
    return [
      { text: "Install dependencies", icon: "fa-solid fa-download", href: "install.js" },
      { text: "Check configuration", icon: "fa-solid fa-check", href: "check.js" },
      { text: "Build & start", icon: "fa-solid fa-play", href: "start.js" },
      { text: "Update", icon: "fa-solid fa-rotate", href: "update.js" },
      { text: "Setup guide", icon: "fa-solid fa-book", href: "README.pinokio.md" }
    ];
  }
};
