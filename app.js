const DEBOUNCE_MS = 220;
const OPTIMIZED_THRESHOLD = 86;

const STOP_WORDS = new Set([
  "the", "and", "that", "with", "this", "from", "into", "your", "about",
  "will", "have", "want", "need", "should", "could", "would", "make",
  "using", "under", "over", "than", "then", "they", "them", "their",
  "what", "when", "where", "which", "while", "onto", "been", "being",
  "because", "there", "here", "also", "very", "more", "most", "really",
  "just", "good", "great", "help", "like"
]);

const elements = {
  promptInput: document.querySelector("#prompt-input"),
  wordCount: document.querySelector("#word-count"),
  typingState: document.querySelector("#typing-state"),
  ratingBadge: document.querySelector("#rating-badge"),
  ratingIcon: document.querySelector("#rating-icon"),
  ratingText: document.querySelector("#rating-text"),
  clarityScore: document.querySelector("#clarity-score"),
  controlScore: document.querySelector("#control-score"),
  contextScore: document.querySelector("#context-score"),
  creativityScore: document.querySelector("#creativity-score"),
  clarityBar: document.querySelector("#clarity-bar"),
  controlBar: document.querySelector("#control-bar"),
  contextBar: document.querySelector("#context-bar"),
  creativityBar: document.querySelector("#creativity-bar"),
  feedbackSummary: document.querySelector("#feedback-summary"),
  focusNext: document.querySelector("#focus-next"),
  suggestionStatus: document.querySelector("#suggestion-status"),
  suggestedAdditions: document.querySelector("#suggested-additions"),
  rewriteButton: document.querySelector("#rewrite-button"),
  rewritePanel: document.querySelector("#rewrite-panel"),
  rewriteOutput: document.querySelector("#rewrite-output"),
  useRewriteButton: document.querySelector("#use-rewrite-button"),
  copyRewriteButton: document.querySelector("#copy-rewrite-button"),
  copyButton: document.querySelector("#copy-button")
};

const state = {
  latestRewrite: ""
};

function debounce(callback, delay) {
  let timeoutId = null;

  return (...args) => {
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => callback(...args), delay);
  };
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function ensureSentence(text) {
  const value = String(text || "").trim();
  if (!value) return "";
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

function updateWordCount(text) {
  const normalized = text.trim();
  const words = normalized ? normalized.split(/\s+/).length : 0;
  elements.wordCount.textContent = String(words);
}

function setTypingState(message) {
  elements.typingState.textContent = message;
}

function extractKeywords(prompt) {
  const words = prompt.toLowerCase().match(/[a-z][a-z-]{3,}/g) || [];
  const unique = [];

  for (const word of words) {
    if (STOP_WORDS.has(word)) continue;
    if (unique.includes(word)) continue;
    unique.push(word);
    if (unique.length === 5) break;
  }

  return unique;
}

function inferDomain(prompt) {
  const text = prompt.toLowerCase();

  if (/\b(teach|lesson|learn|student|study|understand|exam|beginner|course|lecture|practice)\b/.test(text)) {
    return "education";
  }

  if (/\b(dataset|sql|python|dashboard|analysis|analyze|visual|chart|tableau|pandas|insight|stakeholder)\b/.test(text)) {
    return "data";
  }

  if (/\b(app|api|bug|react|javascript|typescript|backend|frontend|refactor|code|architecture|deploy|implementation)\b/.test(text)) {
    return "software";
  }

  if (/\b(email|campaign|landing page|ad copy|social post|brand|cta|marketing|launch|copy|positioning)\b/.test(text)) {
    return "marketing";
  }

  if (/\b(story|poem|creative|fiction|voice|scene|script|narrative|concept)\b/.test(text)) {
    return "creative";
  }

  return "general";
}

function detectSignals(prompt) {
  return {
    hasRole: /\b(you are|act as|as a|as an|expert|specialist|strategist|analyst|engineer|teacher|instructor|developer|copywriter)\b/i.test(prompt),
    hasGoal: /\b(write|create|generate|draft|summarize|explain|analyze|plan|design|improve|rewrite|compare|diagnose|build|teach|help me|show me|walk me through|give me)\b/i.test(prompt),
    hasAudience: /\b(audience|for|customer|user|developer|student|manager|founder|team|stakeholder|reader|executive|beginner)\b/i.test(prompt),
    hasContext: /\b(background|context|about|because|using|based on|goal|objective|situation|dataset|product|market|project|struggle|difficulty|stakes|test|class|exam)\b/i.test(prompt),
    hasOutput: /\b(return|format|as a|as an|bullet|list|table|json|summary|outline|script|report|memo|brief|plan|sections|lesson|step-by-step|guide)\b/i.test(prompt),
    hasConstraints: /\b(under|maximum|minimum|exactly|tone|style|length|word|sentence|step|section|concise|detailed|short|long|simple|beginner-friendly|no filler|clear)\b/i.test(prompt),
    hasExamples: /\b(example|examples|sample|samples|walkthrough|practice question|exercise|tiny example)\b/i.test(prompt),
    hasSuccessBar: /\b(must include|avoid|prioritize|optimize|high quality|focus on|best possible|usable|understand|apply|master)\b/i.test(prompt)
  };
}

function computeDimensions(prompt, signals, keywords) {
  const text = prompt.trim();
  const lower = text.toLowerCase();
  const words = text ? text.split(/\s+/) : [];

  const clarity = clamp(
    (signals.hasGoal ? 30 : 0) +
    (signals.hasRole ? 12 : 0) +
    (signals.hasAudience ? 12 : 0) +
    (words.length >= 18 ? 18 : 0) +
    (keywords.length >= 2 ? 14 : 0) +
    (/\b(goal|objective|deliverable|result)\b/i.test(text) ? 14 : 0)
  );

  const control = clamp(
    (signals.hasOutput ? 30 : 0) +
    (signals.hasConstraints ? 26 : 0) +
    (signals.hasExamples ? 14 : 0) +
    (signals.hasSuccessBar ? 14 : 0) +
    (/\b(return|include|avoid|must|should|format)\b/i.test(text) ? 16 : 0)
  );

  const context = clamp(
    (signals.hasContext ? 32 : 0) +
    (signals.hasAudience ? 12 : 0) +
    (words.length >= 28 ? 16 : 0) +
    (/\b(student|stakeholder|customer|team|project|exam|test|assignment|business)\b/i.test(lower) ? 18 : 0) +
    (/\b(struggle|difficulty|problem|stakes|deadline|outcome)\b/i.test(lower) ? 22 : 0)
  );

  const creativity = clamp(
    (/\b(original|distinct|fresh|unexpected|novel|bold|creative|insightful|surprising)\b/i.test(lower) ? 28 : 0) +
    (/\b(voice|tone|angle|hook|concept)\b/i.test(lower) ? 18 : 0) +
    (/\b(options|alternatives|angles|variations|ideas)\b/i.test(lower) ? 18 : 0) +
    (signals.hasExamples ? 10 : 0) +
    (keywords.length >= 3 ? 10 : 0)
  );

  return { clarity, control, context, creativity };
}

function weightedScore(dimensions) {
  return Math.round(
    dimensions.clarity * 0.31 +
    dimensions.control * 0.29 +
    dimensions.context * 0.28 +
    dimensions.creativity * 0.12
  );
}

function getWeakestDimension(dimensions) {
  return Object.entries(dimensions).sort((a, b) => a[1] - b[1])[0][0];
}

function extractAudience(prompt, domain) {
  const explicit =
    prompt.match(/\b(?:for|audience(?: is|:)?|target audience(?: is|:)?)([^.\n]+)/i) ||
    prompt.match(/\b(stakeholders|executives|customers|developers|students|founders|managers|readers|users|beginners)\b/i);

  if (explicit) {
    return (explicit[1] || explicit[0]).trim().replace(/^[:\s-]+/, "");
  }

  const defaults = {
    education: "a beginner learner",
    data: "stakeholders",
    software: "an engineer",
    marketing: "the target audience",
    creative: "the intended audience",
    general: "the intended audience"
  };

  return defaults[domain];
}

function humanizeTopic(keywords, domain) {
  if (keywords.length >= 3) {
    return `${keywords[0]}, ${keywords[1]}, and ${keywords[2]}`;
  }

  if (keywords.length === 2) {
    return `${keywords[0]} and ${keywords[1]}`;
  }

  if (keywords.length === 1) {
    return keywords[0];
  }

  const defaults = {
    education: "the lesson topic",
    data: "the analysis topic",
    software: "the implementation task",
    marketing: "the messaging task",
    creative: "the creative task",
    general: "the task"
  };

  return defaults[domain];
}

function analyzePrompt(prompt) {
  const trimmed = prompt.trim();

  if (!trimmed) {
    return null;
  }

  const domain = inferDomain(trimmed);
  const keywords = extractKeywords(trimmed);
  const signals = detectSignals(trimmed);
  const dimensions = computeDimensions(trimmed, signals, keywords);
  const score = weightedScore(dimensions);
  const weakest = getWeakestDimension(dimensions);
  const wordCount = trimmed.split(/\s+/).length;

  return {
    prompt: trimmed,
    domain,
    keywords,
    topic: humanizeTopic(keywords, domain),
    audience: extractAudience(trimmed, domain),
    signals,
    dimensions,
    score,
    weakest,
    wordCount,
    contextReady: wordCount >= 24 && signals.hasGoal && (signals.hasContext || signals.hasAudience || signals.hasRole),
    isOptimized: score >= OPTIMIZED_THRESHOLD
  };
}

function summaryWorkingLine(analysis) {
  const strengths = [];

  if (analysis.signals.hasRole) strengths.push("a role");
  if (analysis.signals.hasGoal) strengths.push("a clear goal");
  if (analysis.signals.hasAudience) strengths.push("an audience");
  if (analysis.signals.hasContext) strengths.push("real context");
  if (analysis.signals.hasOutput) strengths.push("output guidance");
  if (analysis.signals.hasConstraints) strengths.push("constraints");

  if (!strengths.length) {
    return "You have the rough idea, but the brief is still too open-ended.";
  }

  if (strengths.length === 1) {
    return `You already gave the model ${strengths[0]}, which is a useful start.`;
  }

  if (strengths.length === 2) {
    return `You already gave the model ${strengths[0]} and ${strengths[1]}, which is a solid base.`;
  }

  return `You already gave the model ${strengths.slice(0, -1).join(", ")}, and ${strengths[strengths.length - 1]}, which is a solid base.`;
}

function getMissingSlots(analysis) {
  const missing = [];

  if (!analysis.signals.hasRole) missing.push("role");
  if (!analysis.signals.hasGoal) missing.push("goal");
  if (!analysis.signals.hasContext) missing.push("context");
  if (!analysis.signals.hasOutput) missing.push("output");
  if (!analysis.signals.hasConstraints) missing.push("constraints");
  if (!analysis.signals.hasExamples) missing.push("examples");
  if (!analysis.signals.hasSuccessBar) missing.push("success bar");

  return missing;
}

function summaryGapLine(analysis) {
  const missing = getMissingSlots(analysis);

  if (!missing.length) {
    return "The structure is already strong. At this point, the prompt mainly benefits from small quality upgrades.";
  }

  if (missing.length === 1) {
    return `The main thing still missing is a clearer ${missing[0]}.`;
  }

  return `The biggest gaps now are ${missing[0]} and ${missing[1]}.`;
}

function focusMessage(analysis) {
  const focus = {
    clarity: "Focus next: make the goal more explicit",
    control: "Focus next: define the output and constraints",
    context: "Focus next: add situation and outcome context",
    creativity: "Focus next: ask for examples or stronger angles"
  };

  return focus[analysis.weakest];
}

function summaryNextLine(analysis) {
  const focus = {
    clarity: "Add one sentence that makes the exact deliverable unmistakable.",
    control: "Add one sentence that defines the format, sections, or quality bar.",
    context: "Add one sentence that explains why this matters and what success looks like.",
    creativity: "Add one sentence that asks for examples, alternatives, or a stronger final quality bar."
  };

  return focus[analysis.weakest];
}

function renderSummary(analysis) {
  elements.focusNext.textContent = focusMessage(analysis);

  elements.feedbackSummary.innerHTML = [
    `<p class="summary-line"><span class="summary-label">What’s working:</span> ${escapeHtml(summaryWorkingLine(analysis))}</p>`,
    `<p class="summary-line"><span class="summary-label">What’s weak:</span> ${escapeHtml(summaryGapLine(analysis))}</p>`,
    `<p class="summary-line"><span class="summary-label">Best next move:</span> ${escapeHtml(summaryNextLine(analysis))}</p>`
  ].join("");
}

function renderScores(dimensions) {
  const scoreMap = [
    ["clarity", elements.clarityScore, elements.clarityBar],
    ["control", elements.controlScore, elements.controlBar],
    ["context", elements.contextScore, elements.contextBar],
    ["creativity", elements.creativityScore, elements.creativityBar]
  ];

  scoreMap.forEach(([key, scoreEl, barEl]) => {
    const value = Math.round(dimensions[key] || 0);
    scoreEl.textContent = String(value);
    barEl.style.width = `${value}%`;
  });
}

function renderRating(score, isOptimized) {
  elements.ratingBadge.className = `rating-badge ${isOptimized ? "rating-badge--success" : "rating-badge--warn"}`;
  elements.ratingIcon.textContent = isOptimized ? ":)" : "!";
  elements.ratingText.textContent = `${score}/100 ${isOptimized ? "Highly optimized" : "Needs refinement"}`;
  elements.copyButton.hidden = !isOptimized;
}

function domainSuggestions(analysis) {
  const bundles = {
    education: {
      output: "Return the answer as a short lesson with sections for each major concept.",
      constraints: "Keep the explanation beginner-friendly, concise, and focused on intuition before jargon.",
      examples: "Use one very small Python example for each concept before moving to the next one.",
      success: "By the end, I should understand when to use each data structure and how it differs from the others.",
      context: "This is for a beginner student who needs to actually understand the material well enough to use it on tests and assignments."
    },
    data: {
      output: "Return the answer as an executive summary followed by key findings and recommended visuals.",
      constraints: "Keep the analysis concise, specific, and decision-useful rather than generic.",
      examples: "Use concrete evidence from the data to support each major claim.",
      success: "The final answer should clearly show the most important insights and what stakeholders should pay attention to.",
      context: "This will be used to explain the data clearly to stakeholders who care about the most important decisions and takeaways."
    },
    software: {
      output: "Return the answer as a step-by-step plan followed by risks, edge cases, and validation steps.",
      constraints: "Keep the advice practical, implementation-minded, and free of generic best-practice filler.",
      examples: "Include short code examples only where they genuinely clarify the implementation.",
      success: "The final answer should be specific enough that I can start implementing immediately.",
      context: "This needs to work in a real project, so the response should stay grounded in actual constraints and tradeoffs."
    },
    marketing: {
      output: "Start with 3 strong messaging angles, then develop the strongest one into the final version.",
      constraints: "Keep the writing specific, persuasive, and free of bland marketing language.",
      examples: "Show one concrete example of the tone or hook you want the copy to achieve.",
      success: "The final answer should feel differentiated and convincing, not like generic brand copy.",
      context: "This is for a real audience, so the response should stay tied to their needs and what will actually resonate."
    },
    creative: {
      output: "Generate 3 distinct concepts first, then fully develop the strongest one.",
      constraints: "Push for a more original, vivid, and less predictable final result.",
      examples: "Include one concrete stylistic example to show the tone or creative direction.",
      success: "The final answer should feel deliberate, memorable, and not like the safest obvious idea.",
      context: "The result should create a strong impression on the intended audience instead of feeling generic."
    },
    general: {
      output: "Return the answer in a clear structure with sections or bullets so it is easy to use.",
      constraints: "Keep the response concise, specific, and free of generic filler.",
      examples: "Include one small concrete example if it helps make the answer easier to apply.",
      success: "The final answer should be directly usable without major editing.",
      context: "This should stay grounded in the actual situation and desired outcome rather than drifting into generic advice."
    }
  };

  return bundles[analysis.domain];
}

function generateNextLineSuggestions(analysis) {
  if (!analysis.contextReady) {
    return {
      status: "Write a bit more and I’ll start predicting stronger next sentences from your actual direction.",
      items: [
        "Add one more sentence about the situation, audience, or output you want."
      ]
    };
  }

  const domain = domainSuggestions(analysis);
  const items = [];

  if (!analysis.signals.hasOutput) {
    items.push(domain.output);
  }

  if (!analysis.signals.hasConstraints) {
    items.push(domain.constraints);
  }

  if (!analysis.signals.hasExamples) {
    items.push(domain.examples);
  }

  if (!analysis.signals.hasSuccessBar) {
    items.push(domain.success);
  }

  if (!analysis.signals.hasContext) {
    items.push(domain.context);
  }

  if (!items.length) {
    items.push(domain.examples);
    items.push(domain.success);
    items.push(domain.constraints);
  }

  return {
    status: "These are predicted next sentences based on the structure your prompt is heading toward.",
    items: items.map(ensureSentence).slice(0, 3)
  };
}

function renderSuggestions(bundle) {
  elements.suggestionStatus.textContent = bundle.status;
  elements.suggestedAdditions.innerHTML = bundle.items
    .map(
      (item) =>
        `<button type="button" class="suggestion-chip" data-suggestion="${escapeHtml(item)}">${escapeHtml(item)}</button>`
    )
    .join("");
}

function appendSuggestionToPrompt(suggestion) {
  const current = elements.promptInput.value.trimEnd();
  let nextValue = current;

  if (nextValue && !/[.!?]$/.test(nextValue)) {
    nextValue += ".";
  }

  if (nextValue) {
    nextValue += "\n";
  }

  nextValue += suggestion;

  elements.promptInput.value = nextValue;
  elements.promptInput.dispatchEvent(new Event("input", { bubbles: true }));
  elements.promptInput.focus();
}

function deriveGoal(prompt) {
  let cleaned = prompt.trim();
  cleaned = cleaned.replace(/^role:\s*/i, "");
  cleaned = cleaned.replace(/^you are[^.?!]*[.?!]\s*/i, "");
  cleaned = cleaned.replace(/^act as[^.?!]*[.?!]\s*/i, "");
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  if (!cleaned) {
    return "Help me complete the task well.";
  }

  return ensureSentence(cleaned);
}

function defaultRole(domain) {
  const roles = {
    education: "an expert teacher",
    data: "a senior analyst",
    software: "a senior engineer",
    marketing: "a senior marketing strategist",
    creative: "a strong creative lead",
    general: "an expert assistant"
  };

  return roles[domain];
}

function buildRewrite(analysis) {
  const domain = domainSuggestions(analysis);
  const roleMatch = analysis.prompt.match(/\b(?:you are|act as|as a|as an)\s+([^.\n]+)/i);
  const role = roleMatch ? roleMatch[1].trim() : defaultRole(analysis.domain);
  const goal = deriveGoal(analysis.prompt);

  return [
    `ROLE: You are ${role}.`,
    `GOAL: ${goal}`,
    `CONTEXT: This is for ${analysis.audience}. ${domain.context}`,
    `OUTPUT: ${domain.output}`,
    `CONSTRAINTS: ${domain.constraints} ${domain.success} ${domain.examples}`
  ].join("\n");
}

function renderRewrite(text) {
  state.latestRewrite = text;
  elements.rewriteOutput.textContent = text;
  elements.rewritePanel.hidden = false;
}

async function copyText(text, button, defaultLabel) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";

    window.setTimeout(() => {
      button.textContent = defaultLabel;
    }, 1200);
  } catch (error) {
    console.error("Clipboard write failed:", error);
    button.textContent = "Clipboard blocked";
  }
}

function renderIdleState() {
  renderScores({ clarity: 0, control: 0, context: 0, creativity: 0 });
  elements.feedbackSummary.textContent = "Start typing to get structured prompt feedback.";
  elements.focusNext.textContent = "Focus next: add a clear goal";
  renderSuggestions({
    status: "Write a bit more and I’ll start suggesting strong next sentences.",
    items: [
      "Add one sentence that makes the task, audience, or desired output clearer."
    ]
  });
  elements.rewritePanel.hidden = true;
  elements.rewriteOutput.textContent = "";
  state.latestRewrite = "";
  elements.ratingBadge.className = "rating-badge rating-badge--pending";
  elements.ratingIcon.textContent = "...";
  elements.ratingText.textContent = "Waiting for input";
  elements.copyButton.hidden = true;
  setTypingState("Idle");
}

function refreshFromPrompt(prompt) {
  const analysis = analyzePrompt(prompt);

  if (!analysis) {
    renderIdleState();
    return;
  }

  renderScores(analysis.dimensions);
  renderRating(analysis.score, analysis.isOptimized);
  renderSummary(analysis);
  renderSuggestions(generateNextLineSuggestions(analysis));
  setTypingState("Updated");
}

function bindEvents() {
  const debouncedRefresh = debounce((value) => {
    refreshFromPrompt(value);
  }, DEBOUNCE_MS);

  elements.promptInput.addEventListener("input", (event) => {
    const value = event.target.value;
    updateWordCount(value);
    setTypingState(value.trim() ? "Typing" : "Idle");
    debouncedRefresh(value);
  });

  elements.suggestedAdditions.addEventListener("click", (event) => {
    const button = event.target.closest(".suggestion-chip");
    if (!button) return;

    const suggestion = button.dataset.suggestion;
    if (!suggestion) return;

    appendSuggestionToPrompt(suggestion);
  });

  elements.rewriteButton.addEventListener("click", () => {
    const analysis = analyzePrompt(elements.promptInput.value);
    if (!analysis) return;

    renderRewrite(buildRewrite(analysis));
  });

  elements.useRewriteButton.addEventListener("click", () => {
    if (!state.latestRewrite) return;

    elements.promptInput.value = state.latestRewrite;
    elements.promptInput.dispatchEvent(new Event("input", { bubbles: true }));
    elements.promptInput.focus();
  });

  elements.copyRewriteButton.addEventListener("click", () => {
    if (!state.latestRewrite) return;
    copyText(state.latestRewrite, elements.copyRewriteButton, "Copy Rewrite");
  });

  elements.copyButton.addEventListener("click", () => {
    const value = elements.promptInput.value.trim();
    if (!value) return;
    copyText(value, elements.copyButton, "Copy Prompt");
  });
}

function initialize() {
  renderIdleState();
  updateWordCount(elements.promptInput.value);
  bindEvents();
}

initialize();
