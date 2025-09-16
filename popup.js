// Tab switching functionality
document.addEventListener("DOMContentLoaded", () => {
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabContents = document.querySelectorAll(".tab-content");

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tabId = btn.dataset.tab;

      tabBtns.forEach((b) => b.classList.remove("active"));
      tabContents.forEach((c) => c.classList.remove("active"));

      btn.classList.add("active");
      document.getElementById(tabId).classList.add("active");
    });
  });

  // Load settings on popup open
  loadSettings();
  loadProfiles();
  updateAnalytics();
});

function loadSettings() {
  chrome.storage.local.get(
    [
      "keywords",
      "feedPrefs",
      "apiChoice",
      "apiKey",
      "intensity",
      "maxVideos",
      "enableNotifications",
      "privacyMode",
      "enableLikes",
      "enableSubscribes",
      "enableNotInterested",
    ],
    (data) => {
      if (data.keywords)
        document.getElementById("keywords").value = data.keywords.join(", ");
      if (data.feedPrefs)
        document.getElementById("feedPrefs").value = data.feedPrefs;
      if (data.apiChoice)
        document.getElementById("apiChoice").value = data.apiChoice;
      if (data.apiKey) document.getElementById("apiKey").value = data.apiKey;
      if (data.intensity !== undefined) {
        document.getElementById("intensity").value = data.intensity;
        document.getElementById("intensityValue").textContent =
          data.intensity + "%";
      }
      if (data.maxVideos)
        document.getElementById("maxVideos").value = data.maxVideos;
      if (data.enableNotifications !== undefined)
        document.getElementById("enableNotifications").checked =
          data.enableNotifications;
      if (data.privacyMode !== undefined)
        document.getElementById("privacyMode").checked = data.privacyMode;
      if (data.enableLikes !== undefined)
        document.getElementById("enableLikes").checked = data.enableLikes;
      if (data.enableSubscribes !== undefined)
        document.getElementById("enableSubscribes").checked =
          data.enableSubscribes;
      if (data.enableNotInterested !== undefined)
        document.getElementById("enableNotInterested").checked =
          data.enableNotInterested;
    }
  );
}

// Intensity slider update
document.getElementById("intensity").addEventListener("input", (e) => {
  document.getElementById("intensityValue").textContent = e.target.value + "%";
});

// Save main settings
document.getElementById("saveBtn").addEventListener("click", () => {
  const keywords = document
    .getElementById("keywords")
    .value.split(",")
    .map((k) => k.trim());
  const feedPrefs = document.getElementById("feedPrefs").value;
  const apiChoice = document.getElementById("apiChoice").value;
  const apiKey = document.getElementById("apiKey").value;
  const intensity = parseInt(document.getElementById("intensity").value);
  const maxVideos = parseInt(document.getElementById("maxVideos").value);
  const enableNotifications = document.getElementById(
    "enableNotifications"
  ).checked;
  const privacyMode = document.getElementById("privacyMode").checked;

  if (!keywords.length || !feedPrefs || !apiKey) {
    document.getElementById("status").textContent = "Please fill all fields!";
    return;
  }

  const enableLikes = document.getElementById("enableLikes").checked;
  const enableSubscribes = document.getElementById("enableSubscribes").checked;
  const enableNotInterested = document.getElementById(
    "enableNotInterested"
  ).checked;

  const settings = {
    keywords,
    feedPrefs,
    apiChoice,
    apiKey,
    intensity,
    maxVideos,
    enableNotifications,
    privacyMode,
    enableLikes,
    enableSubscribes,
    enableNotInterested,
  };

  chrome.storage.local.set(settings, () => {
    document.getElementById("status").textContent =
      "Settings saved! Applied to YouTube.";
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, { action: "applyFilter" });
    });

    if (enableNotifications) {
      chrome.notifications.create({
        type: "basic",
        iconUrl: "icon48.png",
        title: "YouTube Feed Curator",
        message: "Settings applied successfully!",
      });
    }
  });
});

// Profile management
function loadProfiles() {
  chrome.storage.local.get(["profiles", "currentProfile"], (data) => {
    const profiles = data.profiles || { default: {} };
    const currentProfile = data.currentProfile || "default";

    const select = document.getElementById("profileSelect");
    select.innerHTML = "";

    Object.keys(profiles).forEach((name) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name.charAt(0).toUpperCase() + name.slice(1);
      if (name === currentProfile) option.selected = true;
      select.appendChild(option);
    });
  });
}

document.getElementById("profileSelect").addEventListener("change", (e) => {
  chrome.storage.local.set({ currentProfile: e.target.value }, () => {
    loadProfileSettings(e.target.value);
  });
});

function loadProfileSettings(profileName) {
  chrome.storage.local.get(["profiles"], (data) => {
    const profiles = data.profiles || {};
    const profile = profiles[profileName] || {};

    Object.keys(profile).forEach((key) => {
      const element = document.getElementById(key);
      if (element) {
        if (element.type === "checkbox") {
          element.checked = profile[key];
        } else {
          element.value = profile[key];
        }
      }
    });
  });
}

document.getElementById("saveProfileBtn").addEventListener("click", () => {
  const profileName = document
    .getElementById("profileName")
    .value.trim()
    .toLowerCase();
  if (!profileName) return;

  const settings = {
    keywords: document.getElementById("keywords").value,
    feedPrefs: document.getElementById("feedPrefs").value,
    apiChoice: document.getElementById("apiChoice").value,
    intensity: document.getElementById("intensity").value,
    maxVideos: document.getElementById("maxVideos").value,
  };

  chrome.storage.local.get(["profiles"], (data) => {
    const profiles = data.profiles || {};
    profiles[profileName] = settings;

    chrome.storage.local.set({ profiles, currentProfile: profileName }, () => {
      loadProfiles();
      document.getElementById("profileName").value = "";
    });
  });
});

document.getElementById("exportBtn").addEventListener("click", () => {
  chrome.storage.local.get(null, (data) => {
    const exportData = { ...data };
    delete exportData.apiKey; // Don't export API keys for security

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "youtube-feed-modifier-settings.json";
    a.click();
    URL.revokeObjectURL(url);
  });
});

document.getElementById("importBtn").addEventListener("click", () => {
  document.getElementById("importFile").click();
});

document.getElementById("importFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const data = JSON.parse(event.target.result);
      chrome.storage.local.set(data, () => {
        loadSettings();
        loadProfiles();
        document.getElementById("status").textContent =
          "Settings imported successfully!";
      });
    } catch (error) {
      document.getElementById("status").textContent =
        "Error importing settings!";
    }
  };
  reader.readAsText(file);
});

function updateAnalytics() {
  chrome.storage.local.get(["analytics"], (data) => {
    const analytics = data.analytics || {
      videosProcessed: 0,
      videosLiked: 0,
      channelsSubscribed: 0,
      lastUpdated: "Never",
    };

    document.getElementById("videosProcessed").textContent =
      analytics.videosProcessed;
    document.getElementById("videosLiked").textContent = analytics.videosLiked;
    document.getElementById("channelsSubscribed").textContent =
      analytics.channelsSubscribed;
    document.getElementById("lastUpdated").textContent = analytics.lastUpdated;
  });
}
