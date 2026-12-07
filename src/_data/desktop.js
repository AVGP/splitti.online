module.exports = {
  wallpaper: "#008080",
  systemName: "Splitti OS 98 Second Edition",
  user: "Martin",
  folders: [
    {
      id: "photos",
      title: "My Photos",
      icon: "/assets/images/icons/folder-photos.svg",
      collection: "photos",
      type: "photos",
      windowTitle: "C:\\My Documents\\My Photos"
    },
    {
      id: "diary",
      title: "My Diary",
      icon: "/assets/images/icons/folder-diary.svg",
      collection: "diary",
      type: "diary",
      windowTitle: "C:\\My Documents\\My Diary"
    },
    {
      id: "retrospectives",
      title: "Weekly Retros",
      icon: "/assets/images/icons/folder-docs.svg",
      collection: "retrospectives",
      type: "retrospectives",
      windowTitle: "C:\\My Documents\\Weekly Retrospectives"
    },    
    {
      id: "documents",
      title: "My Documents",
      icon: "/assets/images/icons/folder-docs.svg",
      collection: "documents",
      type: "documents",
      windowTitle: "C:\\My Documents"
    }
  ],
  systemShortcuts: [
    {
      id: "keen",
      title: "Commander Keen",
      icon: "/assets/images/icons/keen.svg",
      action: "keen"
    },
    {
      id: "popbubbles",
      title: "Pop Bubbles",
      icon: "/assets/images/icons/popbubbles.svg",
      action: "popbubbles"
    },
    {
      id: "guestbook",
      title: "Guestbook",
      icon: "/assets/images/icons/guestbook.svg",
      action: "guestbook"
    },
    {
      id: "kofi",
      title: "Buy me a tea",
      icon: "/assets/images/icons/tea.svg",
      url: "https://ko-fi.com/splitti"
    },
    {
      id: "computer",
      title: "My Computer",
      icon: "/assets/images/icons/computer.svg",
      action: "system-info"
    },
    {
      id: "recycle",
      title: "Recycle Bin",
      icon: "/assets/images/icons/recycle-bin.svg",
      action: "recycle-bin"
    }
  ]
};
