// content.js - YouTube Feed Curator v3.5 (Complete & Verified)

// --- 0. LOGGING, CONTEXT VALIDATION, AND UI ---

function log(level, message, data) {
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] [YTMOD] [${level.toUpperCase()}] ${message}`;
  if (level === "error") console.error(logEntry, data || "");
  else console.log(logEntry, data || "");
}

function isExtensionContext() {
  const valid =
    typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id;
  if (!valid)
    log("error", "Script is not running in a valid extension context.");
  return valid;
}

function showStatus(text) {
  let status = document.getElementById("yt-feed-modifier-status");
  if (!status) {
    status = document.createElement("div");
    status.id = "yt-feed-modifier-status";
    Object.assign(status.style, {
      position: "fixed",
      top: "10px",
      right: "10px",
      background: "#1a73e8",
      color: "white",
      padding: "10px 18px",
      borderRadius: "8px",
      zIndex: "100001",
      fontSize: "16px",
      boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
      fontFamily: "Roboto, Arial, sans-serif",
    });
    document.body.appendChild(status);
  }
  status.textContent = text;
}

function hideUI() {
  [
    "yt-feed-modifier-status",
    "yt-modifier-stop-button",
    "yt-modifier-progress-container",
    "yt-modifier-todo-box",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });
}

function createStopButton() {
  let stopButton = document.getElementById("yt-modifier-stop-button");
  if (stopButton) return;
  stopButton = document.createElement("button");
  stopButton.id = "yt-modifier-stop-button";
  stopButton.textContent = "Stop AI";
  Object.assign(stopButton.style, {
    position: "fixed",
    top: "55px",
    right: "10px",
    background: "#d93025",
    color: "white",
    padding: "8px 16px",
    borderRadius: "8px",
    zIndex: "100001",
    border: "none",
    cursor: "pointer",
    fontFamily: "Roboto, Arial, sans-serif",
    fontSize: "14px",
    boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
  });
  stopButton.onclick = async () => {
    log("warn", "Stop button clicked by user.");
    showStatus("🛑 Stopping...");
    await clearState();
    hideUI();
    window.location.reload();
  };
  document.body.appendChild(stopButton);
}

function showProgressBar() {
  if (document.getElementById("yt-modifier-progress-container")) return;
  const container = document.createElement("div");
  container.id = "yt-modifier-progress-container";
  Object.assign(container.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "100%",
    height: "6px",
    zIndex: "100002",
    background: "rgba(0, 0, 0, 0.2)",
  });
  const bar = document.createElement("div");
  bar.id = "yt-modifier-progress-bar";
  Object.assign(bar.style, {
    width: "0%",
    height: "100%",
    background: "#1a73e8",
    transition: "width 0.5s ease",
  });
  container.appendChild(bar);
  document.body.appendChild(container);
}

function updateProgressUI(state) {
  if (!state || state.status !== "running") return;
  if (state.phase === "initializing" || typeof state.totalSteps !== "number") {
    showStatus("🚀 Initializing AI...");
    return;
  }
  const { keywordIndex, channelIndex, totalSteps, currentSearch } = state;
  const interactionCount = currentSearch ? currentSearch.interactionCount : 0;
  const currentStep = keywordIndex + channelIndex + interactionCount;
  const percent =
    totalSteps > 0
      ? Math.min(100, Math.round((currentStep / totalSteps) * 100))
      : 0;
  const bar = document.getElementById("yt-modifier-progress-bar");
  if (bar) bar.style.width = `${percent}%`;
  showStatus(`AI is working... (${percent}% complete)`);
}

function showTodoUI(state) {
  let todoBox = document.getElementById("yt-modifier-todo-box");
  if (!todoBox) {
    todoBox = document.createElement("div");
    todoBox.id = "yt-modifier-todo-box";
    Object.assign(todoBox.style, {
      position: "fixed",
      bottom: "10px",
      right: "10px",
      width: "280px",
      maxHeight: "300px",
      background: "white",
      border: "1px solid #ddd",
      borderRadius: "8px",
      zIndex: "100000",
      boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
      fontFamily: "Roboto, Arial, sans-serif",
      fontSize: "14px",
      color: "#333",
      overflowY: "auto",
    });
    const header = document.createElement("div");
    header.id = "yt-modifier-todo-header";
    header.textContent = "Remaining Tasks";
    Object.assign(header.style, {
      padding: "10px",
      fontWeight: "500",
      borderBottom: "1px solid #eee",
      background: "#f5f5f5",
    });
    const list = document.createElement("ul");
    list.id = "yt-modifier-todo-list";
    Object.assign(list.style, {
      listStyle: "none",
      padding: "10px",
      margin: "0",
    });
    todoBox.appendChild(header);
    todoBox.appendChild(list);
    document.body.appendChild(todoBox);
  }
  const list = document.getElementById("yt-modifier-todo-list");
  const header = document.getElementById("yt-modifier-todo-header");
  if (!list || !state.aiContext) return;
  
  const { aiContext, keywordIndex = 0, channelIndex = 0, phase, processedVideosCount = 0, userPrefs } = state;
  const remainingKeywords = (aiContext.expanded_keywords || []).slice(keywordIndex);
  const remainingChannels = (aiContext.suggested_channels || []).slice(channelIndex);
  
  // Update header to show progress
  const maxVideos = userPrefs ? userPrefs.maxVideos : 30;
  if (header) {
    header.textContent = `Progress: ${processedVideosCount}/${maxVideos} videos • Remaining Tasks`;
  }
  
  const items = [];
  
  // Add remaining keywords
  remainingKeywords.forEach(k => {
    items.push({ text: `Search: "${k}"`, type: 'keyword' });
  });
  
  // Add remaining channels  
  remainingChannels.forEach(c => {
    items.push({ text: `Focus on: ${c}`, type: 'channel' });
  });
  
  // Mark current item based on phase
  if (items.length > 0) {
    if (phase === 'searching_keywords' || phase === 'interacting_on_search_results') {
      // If we're in keyword phase, mark first keyword as current
      const firstKeywordIndex = items.findIndex(item => item.type === 'keyword');
      if (firstKeywordIndex >= 0) {
        items[firstKeywordIndex].current = true;
      } else if (items.length > 0) {
        items[0].current = true;
      }
    } else if (phase === 'searching_channels') {
      // If we're in channel phase, mark first channel as current
      const firstChannelIndex = items.findIndex(item => item.type === 'channel');
      if (firstChannelIndex >= 0) {
        items[firstChannelIndex].current = true;
      } else if (items.length > 0) {
        items[0].current = true;
      }
    } else {
      // Default to first item
      items[0].current = true;
    }
  }
  
  list.innerHTML = items
    .map(
      (item) =>
        `<li style="padding: 6px 4px; opacity: ${
          item.current ? 1 : 0.6
        }; font-weight: ${item.current ? "500" : "normal"};">${
          item.current ? "➡️" : "☑️"
        } ${item.text}</li>`
    )
    .join("");
}

// --- 1. STATE MANAGEMENT ---
const STATE_KEY = "ytModifierState";
async function getState() {
  return new Promise((r) =>
    chrome.storage.local.get([STATE_KEY], (res) => r(res[STATE_KEY]))
  );
}
async function setState(newState) {
  const currentState = (await getState()) || {};
  const mergedState = { ...currentState, ...newState };
  log("info", "State transition", {
    from: currentState.phase,
    to: mergedState.phase,
  });
  return new Promise((r) =>
    chrome.storage.local.set({ [STATE_KEY]: mergedState }, r)
  );
}
async function clearState() {
  log("warn", "Clearing state.");
  hideUI();
  return new Promise((r) => chrome.storage.local.remove(STATE_KEY, r));
}

// --- 2. ROBUST HELPERS ---
async function findElementWithWait(selectors, timeout = 5000) {
  return new Promise((resolve) => {
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) return resolve(element);
    }
    const observer = new MutationObserver(() => {
      for (const selector of selectors) {
        const element = document.querySelector(selector);
        if (element) {
          observer.disconnect();
          return resolve(element);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => {
      observer.disconnect();
      resolve(document.querySelector(selectors[0]));
    }, timeout);
  });
}
async function safeNavigate(url) {
  if (window.location.href === url) return;
  log("info", `Navigating to: ${url}`);
  await new Promise((r) => setTimeout(r, 1000)); // Natural 1-second delay
  window.location.href = url;
}
function parseAIResponse(response) {
  try {
    try {
      return JSON.parse(response);
    } catch (e) {}
    const jsonMatch = response.match(/```json\s*(\{[\s\S]*\})\s*```/);
    if (jsonMatch && jsonMatch[1]) return JSON.parse(jsonMatch[1]);
    return { expanded_keywords: [], suggested_channels: [] };
  } catch (error) {
    log("error", "All AI parsing strategies failed", { error, response });
    return null;
  }
}
function validateUserPrefs(prefs) {
  return {
    enableLikes: prefs.enableLikes !== false,
    enableSubscribes: prefs.enableSubscribes !== false,
    enableNotInterested: prefs.enableNotInterested === true,
    intensity: prefs.intensity || 50,
    maxVideos: prefs.maxVideos || 30,
    enableNotifications: prefs.enableNotifications !== false,
    privacyMode: prefs.privacyMode === true,
  };
}

// --- 3. CORE LOGIC HELPERS ---
async function fetchAIContext(keywords, feedPrefs, apiChoice, apiKey) {
  log("info", "Fetching AI context...");
  try {
    const modelName =
      apiChoice === "gemini-pro" ? "gemini-1.5-pro" : "gemini-1.5-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
    const systemPrompt = `You are an expert YouTube content curator AI. Analyze the user's keywords and preferences. Output exactly in this JSON structure (no additional text):
{
  "expanded_keywords": ["keyword1", "keyword2"],
  "suggested_channels": ["channel1", "channel2"]
}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `${systemPrompt}\n\nKeywords: ${keywords.join(
                  ", "
                )}\nFeed Preference: "${feedPrefs}"`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.5,
        },
      }),
    });
    if (!response.ok)
      throw new Error(
        `API request failed: ${response.status} ${await response.text()}`
      );
    const data = await response.json();
    const aiResponseText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!aiResponseText) throw new Error("No response content from AI API");
    return parseAIResponse(aiResponseText);
  } catch (error) {
    log("error", "AI API error", error);
    showStatus("AI API Error: " + error.message);
    return null;
  }
}
function extractVideoMetadata(videoElement) {
  try {
    const titleEl = videoElement.querySelector("#video-title");
    const videoLinkEl = videoElement.querySelector("a#video-title");
    return {
      title: titleEl ? titleEl.textContent.trim() : "",
      videoId: videoLinkEl
        ? new URL(videoLinkEl.href).searchParams.get("v")
        : null,
    };
  } catch (error) {
    log("error", "Error extracting video metadata", { error });
    return { title: "", videoId: null };
  }
}

// --- 4. MAIN CONTROLLER & PHASE HANDLERS ---

async function mainController() {
  if (!isExtensionContext()) return;
  const state = await getState();
  if (!state || state.status !== "running") return;

  log("info", `Controller executing phase: ${state.phase}`);
  createStopButton();
  showProgressBar();
  showTodoUI(state);
  updateProgressUI(state);

  try {
    switch (state.phase) {
      case "initializing":
        await handleInitializingPhase(state);
        break;
      case "starting":
        await setState({ phase: "searching_keywords" });
        await mainController();
        break;
      case "searching_keywords":
      case "searching_channels":
        await handleSearchPhase(state);
        break;
      case "interacting_on_search_results":
        await handleInteractionOnSearchResults(state);
        break;
      case "interacting_on_video_page":
        await handleInteractionOnVideoPage(state);
        break;
      case "finished":
        const processedCount = state.processedVideosCount || 0;
        showStatus(`✅ AI Feed Modification Complete! Processed ${processedCount} videos`);
        
        // Send completion notification if enabled
        if (state.userPrefs.enableNotifications) {
          try {
            await chrome.runtime.sendMessage({
              action: "showNotification",
              title: "YouTube Feed Curator",
              message: `Completed! Processed ${processedCount} videos based on your preferences.`
            });
          } catch (error) {
            log("warn", "Could not send notification", error);
          }
        }
        
        await clearState();
        setTimeout(hideUI, 4000);
        break;
      default:
        throw new Error(`Unknown phase: ${state.phase}`);
    }
  } catch (error) {
    log("error", "Controller error", error);
    await setState({ status: "error", errorMessage: error.message });
    showStatus(`❌ Error: ${error.message}`);
  }
}

async function handleInitializingPhase(state) {
  log("info", "Initializing: Fetching AI context...");
  const { keywords, feedPrefs, apiChoice, apiKey } = state.initData;
  const aiContext = await fetchAIContext(
    keywords,
    feedPrefs,
    apiChoice,
    apiKey
  );
  if (!aiContext) {
    await setState({
      status: "error",
      errorMessage: "Failed to get AI context",
    });
    return;
  }
  const validatedAIContext = {
    expanded_keywords: [],
    suggested_channels: [],
    ...aiContext,
  };
  const totalSteps =
    (validatedAIContext.expanded_keywords.length || 0) +
    (validatedAIContext.suggested_channels.length || 0);
  log("info", `Initialization complete. Total steps calculated: ${totalSteps}`);
  await setState({
    phase: "starting",
    aiContext: validatedAIContext,
    totalSteps: totalSteps,
  });
  await mainController();
}

async function handleSearchPhase(state) {
  const isChannels = state.phase === "searching_channels";
  const items = isChannels
    ? state.aiContext.suggested_channels
    : state.aiContext.expanded_keywords;
  const index = isChannels ? state.channelIndex : state.keywordIndex;

  if (!items || index >= items.length) {
    const nextPhase = isChannels ? "finished" : "searching_channels";
    log("info", `Finished ${state.phase}. Moving to ${nextPhase}`);
    await setState({ phase: nextPhase, keywordIndex: 0, channelIndex: 0 });
    await mainController();
    return;
  }

  const searchTerm = items[index];
  await setState({
    phase: "interacting_on_search_results",
    currentSearch: {
      term: searchTerm,
      type: isChannels ? "channel" : "keyword",
      interactionCount: 0,
    },
  });
  await safeNavigate(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(
      searchTerm
    )}`
  );
}

async function handleInteractionOnSearchResults(state) {
  const { term, type, interactionCount } = state.currentSearch;
  const maxInteractions = Math.max(1, Math.floor((state.userPrefs.intensity / 100) * 3)); // 1-3 interactions based on intensity
  const processedVideosCount = state.processedVideosCount || 0;

  // Check if we've reached the max videos limit
  if (processedVideosCount >= state.userPrefs.maxVideos) {
    log("info", `Reached max videos limit: ${state.userPrefs.maxVideos}`);
    showStatus(`✅ Completed! Processed ${processedVideosCount} videos (limit reached)`);
    
    // Send completion notification if enabled
    if (state.userPrefs.enableNotifications) {
      try {
        await chrome.runtime.sendMessage({
          action: "showNotification",
          title: "YouTube Feed Curator",
          message: `Completed! Processed ${processedVideosCount} videos (limit reached).`
        });
      } catch (error) {
        log("warn", "Could not send notification", error);
      }
    }
    
    await clearState();
    hideUI();
    return;
  }

  if (interactionCount >= maxInteractions) {
    const nextIndexKey = type === "channel" ? "channelIndex" : "keywordIndex";
    const currentIndex =
      type === "channel" ? state.channelIndex : state.keywordIndex;
    await setState({
      phase: type === "channel" ? "searching_channels" : "searching_keywords",
      [nextIndexKey]: currentIndex + 1,
      currentSearch: null,
    });
    await mainController();
    return;
  }

  const videoElements = document.querySelectorAll("ytd-video-renderer");
  if (!videoElements || videoElements.length === 0) {
    const nextIndexKey = type === "channel" ? "channelIndex" : "keywordIndex";
    const currentIndex =
      type === "channel" ? state.channelIndex : state.keywordIndex;
    await setState({
      phase: type === "channel" ? "searching_channels" : "searching_keywords",
      [nextIndexKey]: currentIndex + 1,
      currentSearch: null,
    });
    await mainController();
    return;
  }

  const processedVideosKey = "processed_videos_all_time";
  const processedVideoIds = JSON.parse(
    sessionStorage.getItem(processedVideosKey) || "[]"
  );
  let metadata;
  for (const videoEl of videoElements) {
    const currentMeta = extractVideoMetadata(videoEl);
    if (
      currentMeta &&
      currentMeta.videoId &&
      !processedVideoIds.includes(currentMeta.videoId)
    ) {
      metadata = currentMeta;
      break;
    }
  }

  if (!metadata) {
    const nextIndexKey = type === "channel" ? "channelIndex" : "keywordIndex";
    const currentIndex =
      type === "channel" ? state.channelIndex : state.keywordIndex;
    await setState({
      phase: type === "channel" ? "searching_channels" : "searching_keywords",
      [nextIndexKey]: currentIndex + 1,
      currentSearch: null,
    });
    await mainController();
    return;
  }

  processedVideoIds.push(metadata.videoId);
  sessionStorage.setItem(processedVideosKey, JSON.stringify(processedVideoIds));
  log("info", `Marked video ${metadata.videoId} as processed.`);

  const action = type === "channel" ? "subscribe" : "like";
  await setState({
    phase: "interacting_on_video_page",
    interaction: {
      action,
      videoId: metadata.videoId,
      returnUrl: window.location.href,
    },
    currentSearch: {
      ...state.currentSearch,
      interactionCount: interactionCount + 1,
    },
    processedVideosCount: processedVideosCount + 1,
  });
  await safeNavigate(`https://www.youtube.com/watch?v=${metadata.videoId}`);
}

async function handleInteractionOnVideoPage(state) {
  const { action, videoId, returnUrl } = state.interaction;
  log("info", `On video page ${videoId} to perform '${action}'`);

  if (!window.location.href.includes(videoId)) {
    log("error", "Landed on wrong video page!", {
      expected: videoId,
      actual: window.location.href,
    });
    await setState({
      interaction: null,
      phase: "interacting_on_search_results",
    });
    await safeNavigate(returnUrl);
    return;
  }

  let success = false;
  if (action === "like" && state.userPrefs.enableLikes) {
    const likeButton = await findElementWithWait([
      "#like-button button",
      'button[aria-label*="like this video"]',
    ]);
    if (likeButton && likeButton.getAttribute("aria-pressed") !== "true") {
      likeButton.click();
      success = true;
    }
  } else if (action === "subscribe" && state.userPrefs.enableSubscribes) {
    const subButton = await findElementWithWait([
      "#subscribe-button button",
      'button[aria-label*="Subscribe"]',
    ]);
    if (
      subButton &&
      subButton.textContent.toLowerCase().includes("subscribe")
    ) {
      subButton.click();
      success = true;
    }
  } else if (action === "not_interested" && state.userPrefs.enableNotInterested) {
    // Try to find and click the "Not interested" option
    const moreButton = await findElementWithWait([
      'button[aria-label*="More actions"]',
      '.ytd-menu-renderer button[aria-label*="More"]'
    ]);
    if (moreButton) {
      moreButton.click();
      await new Promise(r => setTimeout(r, 1000));
      
      const notInterestedButton = await findElementWithWait([
        'tp-yt-paper-listbox [role="menuitem"]:contains("Not interested")',
        'ytd-menu-service-item-renderer:contains("Not interested")'
      ]);
      if (notInterestedButton) {
        notInterestedButton.click();
        success = true;
      }
    }
  }

  log(
    "info",
    `Action '${action}' was ${
      success ? "successful" : "not successful or skipped"
    }.`
  );
  await new Promise((r) => setTimeout(r, 2000));

  await setState({ phase: "interacting_on_search_results", interaction: null });
  await safeNavigate(returnUrl);
}

// --- 5. ENTRY POINTS ---

chrome.runtime.onMessage.addListener(async (request) => {
  if (request.action === "applyFilter") {
    log("info", "ACTION: applyFilter received.");
    const data = await new Promise((r) => chrome.storage.local.get(null, r));
    if (!data.keywords || !data.feedPrefs || !data.apiKey)
      return showStatus("❌ Missing required settings.");

    const userPrefs = validateUserPrefs(data);
    
    await setState({
      status: "running",
      phase: "initializing",
      initData: {
        keywords: data.keywords,
        feedPrefs: data.feedPrefs,
        apiChoice: data.apiChoice,
        apiKey: data.apiKey,
      },
      userPrefs: userPrefs,
      keywordIndex: 0,
      channelIndex: 0,
      totalSteps: 1,
      processedVideosCount: 0,
    });
    await mainController();
  }
});

if (isExtensionContext()) {
  chrome.storage.local.get([STATE_KEY], (result) => {
    if (result[STATE_KEY] && result[STATE_KEY].status === "running") {
      createStopButton();
      showProgressBar();
      showTodoUI(result[STATE_KEY]);
    }
  });
  setTimeout(mainController, 500);
}
