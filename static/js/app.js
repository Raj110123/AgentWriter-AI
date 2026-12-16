const runForm = document.getElementById("runForm");
const topicInput = document.getElementById("topicInput");
const runButton = document.getElementById("runButton");
const newStoryButton = document.getElementById("newStoryButton");
const stopButton = document.getElementById("stopButton");
const retryButton = document.getElementById("retryButton");
const pipelineToggle = document.getElementById("pipelineToggle");
const pipelineToggleLabel = document.getElementById("pipelineToggleLabel");
const drawerBackdrop = document.getElementById("drawerBackdrop");
const composer = document.getElementById("composer");
const workbench = document.getElementById("workbench");
const story = document.getElementById("story");
const studioPanel = document.getElementById("studioPanel");
const articleContent = document.getElementById("articleContent");
const storyKicker = document.getElementById("storyKicker");
const readingTime = document.getElementById("readingTime");
const storyDate = document.getElementById("storyDate");
const modeTag = document.getElementById("modeTag");
const runStatusBadge = document.getElementById("runStatusBadge");
const overallStatus = document.getElementById("overallStatus");
const overallElapsed = document.getElementById("overallElapsed");
const overallProgress = document.getElementById("overallProgress");
const planTaskCount = document.getElementById("planTaskCount");
const planMetadata = document.getElementById("planMetadata");
const taskCards = document.getElementById("taskCards");
const planEmpty = document.getElementById("planEmpty");
const sourceCountBadge = document.getElementById("sourceCountBadge");
const sourceSummary = document.getElementById("sourceSummary");
const sourceDetails = document.getElementById("sourceDetails");
const sourceList = document.getElementById("sourceList");
const queryDetails = document.getElementById("queryDetails");
const querySummary = document.getElementById("querySummary");
const queryList = document.getElementById("queryList");
const routeModeBadge = document.getElementById("routeModeBadge");
const workerCount = document.getElementById("workerCount");
const workerProgressLabel = document.getElementById("workerProgressLabel");
const workerProgress = document.getElementById("workerProgress");
const workerList = document.getElementById("workerList");
const visualGallery = document.getElementById("visualGallery");
const visualCount = document.getElementById("visualCount");
const visualCards = document.getElementById("visualCards");
const errorBanner = document.getElementById("errorBanner");
const errorText = document.getElementById("errorText");
const copyButton = document.getElementById("copyButton");
const downloadButton = document.getElementById("downloadButton");
const healthDot = document.getElementById("healthDot");
const healthText = document.getElementById("healthText");
const toast = document.getElementById("toast");

const agentIds = ["router", "research", "orchestrator", "workers", "reducer"];
const nodeDetails = {
    router: document.getElementById("routerDetail"),
    research: document.getElementById("researchDetail"),
    orchestrator: document.getElementById("orchestratorDetail"),
    workers: document.getElementById("workersDetail"),
    reducer: document.getElementById("reducerDetail"),
};
const nodeTimers = {};

let abortController = null;
let finalMarkdown = "";
let selectedMode = "";
let totalTasks = 0;
let tasks = [];
let taskStatuses = new Map();
let completedSections = new Map();
let plannedImages = [];
let runStartedAt = 0;
let runEndedAt = 0;
let currentProgress = 0;
let runToken = 0;
let toastTimer = null;
let pipelineHidden = false;

const mobileLayout = window.matchMedia("(max-width: 1100px)");


function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(
        () => toast.classList.remove("show"),
        1800,
    );
}


function formatElapsed(milliseconds) {
    return `${(Math.max(0, milliseconds) / 1000).toFixed(1)}s`;
}


function refreshElapsedTimers() {
    const now = performance.now();
    overallElapsed.textContent = runStartedAt
        ? formatElapsed((runEndedAt || now) - runStartedAt)
        : "0.0s";

    Object.entries(nodeTimers).forEach(([id, timing]) => {
        const element = document.getElementById(`${id}Elapsed`);
        if (!element || !timing.startedAt) {
            return;
        }

        element.textContent = formatElapsed(
            (timing.endedAt || now) - timing.startedAt,
        );
    });
}


function updateProgress(value) {
    currentProgress = Math.max(
        currentProgress,
        Math.min(100, Math.round(value)),
    );
    overallProgress.style.width = `${currentProgress}%`;
}


function setOverallStatus(message, progress) {
    overallStatus.textContent = message;
    if (progress !== undefined) {
        updateProgress(progress);
    }
}


function setRunBadge(status) {
    runStatusBadge.textContent = status;
    runStatusBadge.className = "run-status-badge";
    if (status === "Running") {
        runStatusBadge.classList.add("is-running");
    } else if (status === "Completed") {
        runStatusBadge.classList.add("is-completed");
    }
}


function setAgentState(id, state, detail) {
    if (!agentIds.includes(id)) {
        return;
    }

    const node = document.querySelector(`[data-agent="${id}"]`);
    const badge = document.getElementById(`${id}Status`);
    if (!node || !badge) {
        return;
    }

    node.classList.remove(
        "is-idle",
        "is-running",
        "is-completed",
        "is-skipped",
        "is-failed",
    );
    node.classList.add(`is-${state}`);

    const labels = {
        idle: "Idle",
        running: "Running...",
        completed: "Done",
        skipped: "Skipped",
        failed: "Failed",
    };
    badge.textContent = labels[state] || "Idle";

    if (state === "running") {
        nodeTimers[id] = nodeTimers[id] || {};
        nodeTimers[id].startedAt = nodeTimers[id].startedAt || performance.now();
        nodeTimers[id].endedAt = 0;
    } else if (state === "completed" || state === "failed") {
        if (nodeTimers[id]?.startedAt) {
            nodeTimers[id].endedAt = performance.now();
        }
    }

    if (detail) {
        nodeDetails[id].textContent = detail;
    }
    refreshElapsedTimers();
}


function updateConnector(id, state) {
    const connector = document.getElementById(id);
    if (!connector) {
        return;
    }
    connector.classList.remove("is-active", "is-complete");
    if (state) {
        connector.classList.add(`is-${state}`);
    }
}


function updateMode(mode) {
    selectedMode = typeof mode === "string" ? mode : "";
    modeTag.hidden = !selectedMode;
    modeTag.textContent = selectedMode.replaceAll("_", " ");
    routeModeBadge.hidden = !selectedMode;
    routeModeBadge.textContent = selectedMode.toUpperCase();
}


function setStoryDate() {
    const today = new Date();
    storyDate.dateTime = today.toISOString().slice(0, 10);
    storyDate.textContent = today.toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
    });
}


function updateReadingTime(markdown) {
    const words = String(markdown)
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
    readingTime.textContent = `${Math.max(1, Math.ceil(words / 200))} min read`;
}


function renderMarkdown(markdown) {
    return DOMPurify.sanitize(marked.parse(String(markdown || "")));
}


function highlightCode(container) {
    if (!window.hljs) {
        return;
    }
    container.querySelectorAll("pre code").forEach(block => {
        window.hljs.highlightElement(block);
    });
}


function convertImageCaptions(container) {
    container.querySelectorAll("p").forEach(paragraph => {
        const image = paragraph.querySelector("img");
        if (!image) {
            return;
        }

        const source = image.getAttribute("src") || "";
        if (source.startsWith("images/")) {
            image.setAttribute("src", `/${source}`);
        }

        let caption = paragraph.querySelector("em");
        let separateCaption = null;
        if (!caption) {
            const nextParagraph = paragraph.nextElementSibling;
            const nextEm = nextParagraph?.matches("p")
                && nextParagraph.children.length === 1
                ? nextParagraph.querySelector("em")
                : null;
            if (
                nextEm
                && nextParagraph.textContent.trim() === nextEm.textContent.trim()
            ) {
                caption = nextEm;
                separateCaption = nextParagraph;
            }
        }

        const figure = document.createElement("figure");
        figure.appendChild(image);
        if (caption) {
            const figcaption = document.createElement("figcaption");
            figcaption.textContent = caption.textContent;
            figure.appendChild(figcaption);
        }
        separateCaption?.remove();
        paragraph.replaceWith(figure);
    });
}


function resetNodeStates() {
    agentIds.forEach(id => {
        nodeTimers[id] = { startedAt: 0, endedAt: 0 };
        const node = document.querySelector(`[data-agent="${id}"]`);
        node?.classList.remove(
            "is-running",
            "is-completed",
            "is-skipped",
            "is-failed",
        );
        node?.classList.add("is-idle");
        document.getElementById(`${id}Status`).textContent = "Idle";
        document.getElementById(`${id}Elapsed`).textContent = "—";
    });
    document.getElementById("routerDetail").textContent =
        "Waiting to classify the topic";
    document.getElementById("researchDetail").textContent =
        "Waiting for routing decision";
    document.getElementById("orchestratorDetail").textContent =
        "Waiting to shape the blueprint";
    document.getElementById("workersDetail").textContent =
        "Waiting for the article plan";
    document.getElementById("reducerDetail").textContent =
        "Waiting to assemble sections";
}


function resetStudio() {
    finalMarkdown = "";
    selectedMode = "";
    totalTasks = 0;
    tasks = [];
    taskStatuses = new Map();
    completedSections = new Map();
    plannedImages = [];
    runStartedAt = 0;
    runEndedAt = 0;
    currentProgress = 0;

    updateProgress(0);
    setRunBadge("Ready");
    setOverallStatus("Waiting for a story");
    refreshElapsedTimers();
    resetNodeStates();

    updateMode("");
    document.getElementById("queryDetails").hidden = true;
    document.getElementById("queryDetails").open = false;
    queryList.replaceChildren();
    querySummary.textContent = "Search queries";
    routeModeBadge.hidden = true;

    sourceCountBadge.hidden = true;
    sourceDetails.hidden = true;
    sourceDetails.open = false;
    sourceList.replaceChildren();
    sourceSummary.textContent = "Verified sources";

    document.getElementById("agentGraph").classList.remove("is-research-skipped");
    document.getElementById("skipResearchConnector").hidden = true;
    document.getElementById("routeResearchConnector").hidden = false;
    updateConnector("routeResearchConnector", "");
    updateConnector("researchOrchestratorConnector", "");
    updateConnector("orchestratorWorkersConnector", "");
    updateConnector("workersReducerConnector", "");

    document.querySelectorAll("[data-substage]").forEach(step => {
        step.classList.remove("is-running", "is-completed");
        step.querySelector(".step-state").textContent = "Waiting";
    });

    workerCount.textContent = "0 Parallel Workers";
    workerProgressLabel.textContent = "0/0 Complete";
    workerProgress.style.width = "0%";
    workerList.replaceChildren();
    const workerEmpty = document.createElement("span");
    workerEmpty.className = "worker-empty";
    workerEmpty.textContent = "Workers appear after planning.";
    workerList.appendChild(workerEmpty);

    visualGallery.hidden = true;
    visualCount.textContent = "";
    visualCards.replaceChildren();

    planTaskCount.textContent = "0 tasks";
    planMetadata.hidden = true;
    planMetadata.replaceChildren();
    taskCards.replaceChildren();
    planEmpty.hidden = false;
    taskCards.appendChild(planEmpty);

    articleContent.replaceChildren();
    articleContent.dataset.title = "";
    storyKicker.textContent = "Live draft";
    readingTime.textContent = "1 min read";
    storyDate.textContent = "";
    storyDate.removeAttribute("datetime");
    modeTag.hidden = true;

    workbench.hidden = true;
    story.hidden = true;
    composer.hidden = false;
    errorBanner.hidden = true;
    copyButton.hidden = true;
    downloadButton.hidden = true;
    downloadButton.href = "#";
    downloadButton.setAttribute("aria-disabled", "true");
    stopButton.hidden = true;

    pipelineHidden = false;
    studioPanel.classList.remove("is-open");
    workbench.classList.remove("pipeline-hidden");
    drawerBackdrop.hidden = true;
    pipelineToggle.hidden = true;
    setPipelineToggleLabel(true);
    topicInput.disabled = false;
    runButton.disabled = false;
}


function applyPipelineLayout(openMobilePanel = false) {
    if (workbench.hidden) {
        return;
    }

    if (mobileLayout.matches) {
        workbench.classList.remove("pipeline-hidden");
        studioPanel.classList.toggle("is-open", openMobilePanel);
        drawerBackdrop.hidden = !openMobilePanel;
        setPipelineToggleLabel(openMobilePanel);
    } else {
        studioPanel.classList.remove("is-open");
        drawerBackdrop.hidden = true;
        workbench.classList.toggle("pipeline-hidden", pipelineHidden);
        setPipelineToggleLabel(!pipelineHidden);
    }
}


function setPipelineToggleLabel(isOpen) {
    const fullLabel = isOpen ? "Hide Pipeline" : "Show Agent Pipeline";
    pipelineToggle.setAttribute("aria-label", fullLabel);
    pipelineToggleLabel.textContent = mobileLayout.matches
        ? isOpen
            ? "Hide"
            : "Agents"
        : fullLabel;
}


function togglePipeline() {
    if (mobileLayout.matches) {
        applyPipelineLayout(!studioPanel.classList.contains("is-open"));
    } else {
        pipelineHidden = !pipelineHidden;
        applyPipelineLayout();
    }
}


function handleStage(event) {
    const id = event.id;
    if (!agentIds.includes(id)) {
        return;
    }

    if (event.status === "running") {
        setAgentState(id, "running", event.detail || event.label);
        setRunBadge("Running");
        setOverallStatus(event.detail || event.label || "Agents are working");
        if (id === "router") {
            updateConnector("routeResearchConnector", "active");
        } else if (id === "orchestrator") {
            updateConnector("researchOrchestratorConnector", "active");
        } else if (id === "workers") {
            updateConnector("orchestratorWorkersConnector", "active");
            startWorkers();
        } else if (id === "reducer") {
            updateConnector("workersReducerConnector", "active");
        }
    } else if (event.status === "completed") {
        setAgentState(id, "completed", event.detail || "Step complete");
        if (id === "router") {
            updateConnector(
                "routeResearchConnector",
                document.getElementById("agentGraph").classList.contains("is-research-skipped")
                    ? ""
                    : "complete",
            );
        } else if (id === "research") {
            updateConnector("researchOrchestratorConnector", "complete");
        } else if (id === "orchestrator") {
            updateConnector("orchestratorWorkersConnector", "complete");
        } else if (id === "workers") {
            updateConnector("workersReducerConnector", "complete");
            completeRemainingWorkers();
        } else if (id === "reducer") {
            setOverallStatus("Article assembled", 96);
        }
    }
}


function handleRouting(event) {
    updateMode(event.mode);
    const strategy = String(event.mode || "unknown").replaceAll("_", " ").toUpperCase();
    document.getElementById("routerDetail").textContent = event.needs_research
        ? `Research required · ${strategy}`
        : `Evergreen route · ${strategy}`;

    const queries = Array.isArray(event.queries) ? event.queries : [];
    queryList.replaceChildren();
    queries.forEach(query => {
        const item = document.createElement("li");
        item.textContent = String(query);
        queryList.appendChild(item);
    });
    queryDetails.hidden = queries.length === 0;
    queryDetails.open = false;
    querySummary.textContent = `${queries.length} search ${queries.length === 1 ? "query" : "queries"}`;

    const graph = document.getElementById("agentGraph");
    if (event.needs_research === false) {
        graph.classList.add("is-research-skipped");
        document.getElementById("routeResearchConnector").hidden = true;
        document.getElementById("skipResearchConnector").hidden = false;
        setAgentState("research", "skipped", "Skipped (Evergreen Topic)");
    } else {
        graph.classList.remove("is-research-skipped");
        document.getElementById("routeResearchConnector").hidden = false;
        document.getElementById("skipResearchConnector").hidden = true;
        setAgentState("research", "idle", "Waiting for source research");
    }

    setOverallStatus(
        event.needs_research
            ? "Researching sources..."
            : "Routing directly to the orchestrator...",
        8,
    );
}


function sourceDomain(sourceUrl) {
    try {
        const parsed = new URL(sourceUrl);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return parsed.hostname.replace(/^www\./, "");
        }
    } catch {
        return "";
    }
    return "";
}


function renderSources(event) {
    const evidence = Array.isArray(event.evidence) ? event.evidence : [];
    const count = Number(event.count) || evidence.length;
    sourceCountBadge.hidden = false;
    sourceCountBadge.textContent =
        `${count} Deduplicated ${count === 1 ? "Source" : "Sources"}`;
    sourceSummary.textContent = `Verified sources (${count})`;
    sourceList.replaceChildren();

    evidence.forEach(source => {
        const item = document.createElement("li");
        const domain = sourceDomain(source.url);

        if (domain) {
            const link = document.createElement("a");
            link.className = "source-link";
            link.href = source.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = source.title || domain;
            item.appendChild(link);
        } else {
            const title = document.createElement("span");
            title.className = "source-link";
            title.textContent = source.title || "Untitled source";
            item.appendChild(title);
        }

        const meta = document.createElement("span");
        meta.className = "source-meta";
        meta.textContent = [domain, source.published_at]
            .filter(Boolean)
            .join(" · ") || "Verified source";
        item.appendChild(meta);
        sourceList.appendChild(item);
    });

    sourceDetails.hidden = evidence.length === 0;
    sourceDetails.open = false;
    setAgentState(
        "research",
        "completed",
        `Prepared ${count} deduplicated ${count === 1 ? "source" : "sources"}`,
    );
    updateConnector("routeResearchConnector", "complete");
    setOverallStatus(`Research complete · ${count} sources`, 23);
}


function makeMetadataPill(label, value) {
    const pill = document.createElement("span");
    pill.className = "metadata-pill";
    const strong = document.createElement("strong");
    strong.textContent = `${label}:`;
    pill.append(strong, document.createTextNode(` ${value || "—"}`));
    return pill;
}


function renderTaskCard(task) {
    const id = String(task.id);
    const card = document.createElement("article");
    card.className = "task-card";
    card.dataset.taskId = id;

    const heading = document.createElement("div");
    heading.className = "task-card-heading";

    const taskId = document.createElement("span");
    taskId.className = "task-id";
    taskId.textContent = `Task #${id}`;

    const title = document.createElement("h4");
    title.className = "task-title";
    title.textContent = task.title || `Section ${id}`;

    const status = document.createElement("span");
    status.className = "task-status";
    status.textContent = "Pending";
    status.dataset.taskStatus = id;

    heading.append(taskId, title, status);
    card.appendChild(heading);

    const goal = document.createElement("p");
    goal.className = "task-goal";
    goal.textContent = task.goal || "";
    card.appendChild(goal);

    const tags = document.createElement("div");
    tags.className = "task-tags";
    const capabilityTags = [
        ["requires_code", "Code"],
        ["requires_citations", "Citations"],
        ["requires_research", "Research"],
    ];
    capabilityTags.forEach(([property, label]) => {
        if (task[property]) {
            const tag = document.createElement("span");
            tag.className = "task-tag";
            tag.textContent = label;
            tags.appendChild(tag);
        }
    });

    const words = document.createElement("span");
    words.className = "task-tag";
    words.textContent = `${Number(task.target_words) || 0} words`;
    tags.appendChild(words);
    card.appendChild(tags);
    return card;
}


function renderPlan(plan) {
    tasks = Array.isArray(plan.tasks) ? [...plan.tasks] : [];
    tasks.sort((left, right) => Number(left.id) - Number(right.id));
    totalTasks = tasks.length;
    taskStatuses = new Map(tasks.map(task => [String(task.id), "pending"]));
    completedSections = new Map();
    plannedImages = [];

    planTaskCount.textContent = `${totalTasks} ${totalTasks === 1 ? "task" : "tasks"}`;
    const totalWords = tasks.reduce(
        (sum, task) => sum + (Number(task.target_words) || 0),
        0,
    );

    planMetadata.replaceChildren(
        makeMetadataPill("Format", String(plan.blog_kind || "explainer").replaceAll("_", " ")),
        makeMetadataPill("Audience", plan.audience),
        makeMetadataPill("Tone", plan.tone),
        makeMetadataPill("Target", `${totalWords.toLocaleString()} words`),
    );
    planMetadata.hidden = false;
    taskCards.replaceChildren();
    planEmpty.hidden = true;
    tasks.forEach(task => taskCards.appendChild(renderTaskCard(task)));

    workerCount.textContent = `${totalTasks} Parallel ${totalTasks === 1 ? "Worker" : "Workers"}`;
    workerProgressLabel.textContent = `0/${totalTasks} Complete`;
    workerProgress.style.width = "0%";
    renderWorkerPills();

    const heading = document.createElement("h1");
    heading.textContent = plan.blog_title || topicInput.value.trim();
    articleContent.dataset.title = heading.textContent;
    articleContent.replaceChildren(heading);
    updateReadingTime(heading.textContent);
    setStoryDate();
    updateMode(selectedMode);

    setAgentState(
        "orchestrator",
        "completed",
        `Blueprint created · ${totalTasks} sections`,
    );
    updateConnector("researchOrchestratorConnector", "complete");
    updateConnector("orchestratorWorkersConnector", "active");
    setOverallStatus("Blueprint ready · parallel workers starting", 28);
}


function updateTaskStatus(id, status) {
    const taskId = String(id);
    taskStatuses.set(taskId, status);

    const card = taskCards.querySelector(`[data-task-id="${CSS.escape(taskId)}"]`);
    if (card) {
        card.classList.remove("is-running", "is-completed");
        if (status === "writing") {
            card.classList.add("is-running");
        } else if (status === "completed") {
            card.classList.add("is-completed");
        }
    }

    const badge = taskCards.querySelector(`[data-task-status="${CSS.escape(taskId)}"]`);
    if (badge) {
        badge.classList.remove("is-running", "is-completed");
        badge.textContent = status === "writing"
            ? "Writing..."
            : status === "completed"
                ? "Completed ✓"
                : "Pending";
        if (status === "writing") {
            badge.classList.add("is-running");
        } else if (status === "completed") {
            badge.classList.add("is-completed");
        }
    }
}


function renderWorkerPills() {
    workerList.replaceChildren();
    if (!tasks.length) {
        const empty = document.createElement("span");
        empty.className = "worker-empty";
        empty.textContent = "Workers appear after planning.";
        workerList.appendChild(empty);
        return;
    }

    tasks.forEach(task => {
        const id = String(task.id);
        const status = taskStatuses.get(id) || "pending";
        const pill = document.createElement("span");
        pill.className = "worker-pill";
        if (status === "writing") {
            pill.classList.add("is-running");
        } else if (status === "completed") {
            pill.classList.add("is-completed");
        }
        pill.textContent = status === "completed"
            ? `Task #${id} ✓`
            : status === "writing"
                ? `Task #${id} Writing...`
                : `Task #${id} Queued`;
        workerList.appendChild(pill);
    });
}


function updateWorkerProgress() {
    const completeCount = Array.from(taskStatuses.values())
        .filter(status => status === "completed").length;
    const percent = totalTasks
        ? (completeCount / totalTasks) * 100
        : 0;
    workerCount.textContent = `${totalTasks} Parallel ${totalTasks === 1 ? "Worker" : "Workers"}`;
    workerProgressLabel.textContent = `${completeCount}/${totalTasks} Complete`;
    workerProgress.style.width = `${percent}%`;
    renderWorkerPills();
}


function startWorkers() {
    tasks.forEach(task => {
        const id = String(task.id);
        if (taskStatuses.get(id) !== "completed") {
            updateTaskStatus(id, "writing");
        }
    });
    renderWorkerPills();
    setAgentState("workers", "running", "Parallel section workers are writing");
    updateWorkerProgress();
}


function completeRemainingWorkers() {
    tasks.forEach(task => {
        updateTaskStatus(task.id, "completed");
    });
    updateWorkerProgress();
}


function renderWorkerSection(event) {
    const id = String(event.task_id);
    if (!taskStatuses.has(id)) {
        return;
    }

    taskStatuses.set(id, "completed");
    completedSections.set(Number(event.task_id), {
        title: event.title || `Section ${id}`,
        markdown: String(event.markdown || ""),
    });
    updateTaskStatus(id, "completed");
    updateWorkerProgress();

    const heading = document.createElement("h1");
    heading.textContent = articleContent.dataset.title || topicInput.value.trim();
    articleContent.replaceChildren(heading);
    Array.from(completedSections.entries())
        .sort((left, right) => left[0] - right[0])
        .forEach(([, section]) => appendRenderedSection(section.title, section.markdown));

    const articleDraft = Array.from(completedSections.values())
        .map(section => section.markdown)
        .join("\n");
    updateReadingTime(`${heading.textContent}\n${articleDraft}`);

    const completeCount = Array.from(taskStatuses.values())
        .filter(status => status === "completed").length;
    setOverallStatus(
        `Writing sections · ${completeCount}/${totalTasks} complete`,
        28 + (completeCount / Math.max(totalTasks, 1)) * 55,
    );
}


function appendRenderedSection(title, markdown) {
    const section = document.createElement("section");
    section.className = "progressive-section";
    section.innerHTML = renderMarkdown(markdown);
    if (!section.querySelector("h1, h2, h3, h4, h5, h6")) {
        const heading = document.createElement("h2");
        heading.textContent = title;
        section.prepend(heading);
    }
    convertImageCaptions(section);
    highlightCode(section);
    articleContent.appendChild(section);
}


function setSubstage(id, state) {
    const step = document.querySelector(`[data-substage="${CSS.escape(id)}"]`);
    if (!step) {
        return;
    }
    step.classList.remove("is-running", "is-completed");
    if (state === "running" || state === "completed") {
        step.classList.add(`is-${state}`);
    }
    step.querySelector(".step-state").textContent =
        state === "completed" ? "Done" : state === "running" ? "Running" : "Waiting";
}


function renderVisualPlans(images) {
    plannedImages = Array.isArray(images) ? images : [];
    visualCards.replaceChildren();
    visualCount.textContent = `${plannedImages.length} planned`;
    visualGallery.hidden = plannedImages.length === 0;

    plannedImages.forEach((image, index) => {
        const filename = String(image.filename || `visual-${index + 1}.png`)
            .split(/[\\/]/)
            .pop();
        const card = document.createElement("figure");
        card.className = "visual-card";

        const frame = document.createElement("div");
        frame.className = "visual-frame";
        frame.dataset.filename = filename;

        const placeholder = document.createElement("span");
        placeholder.textContent = "Planned visual";

        const thumbnail = document.createElement("img");
        thumbnail.alt = image.alt || image.caption || "Planned technical visual";
        thumbnail.addEventListener("load", () => {
            frame.classList.add("has-image");
            placeholder.hidden = true;
        });
        thumbnail.addEventListener("error", () => {
            placeholder.textContent = "Image unavailable";
        });
        frame.append(placeholder, thumbnail);
        card.appendChild(frame);

        const caption = document.createElement("figcaption");
        caption.className = "visual-caption";
        caption.textContent = image.caption || image.alt || "Technical visual";
        card.appendChild(caption);

        const fileLabel = document.createElement("div");
        fileLabel.className = "visual-filename";
        fileLabel.textContent = filename;
        card.appendChild(fileLabel);
        visualCards.appendChild(card);
    });
}


function loadVisualThumbnails() {
    visualCards.querySelectorAll(".visual-frame").forEach(frame => {
        const filename = frame.dataset.filename || "";
        const image = frame.querySelector("img");
        if (filename && image) {
            image.src = `/images/${encodeURIComponent(filename)}?v=${Date.now()}`;
        }
    });
}


function handleSubstage(event) {
    const state = event.status === "completed" ? "completed" : "running";
    setSubstage(event.id, state);

    const labels = {
        merge_content: "Merging worker sections",
        decide_images: "Planning technical visuals",
        generate_images: "Generating and placing visuals",
    };
    setAgentState("reducer", "running", labels[event.id] || event.label);
    if (event.id === "merge_content") {
        updateConnector("workersReducerConnector", "active");
        setOverallStatus("Merging worker sections...", 88);
    } else if (event.id === "decide_images") {
        setOverallStatus("Planning technical visuals...", 91);
    } else if (event.id === "generate_images") {
        setOverallStatus("Generating and placing visuals...", 94);
    }
}


function displayFinalResult(event) {
    finalMarkdown = String(event.markdown || "");
    articleContent.dataset.title = "";
    articleContent.innerHTML = renderMarkdown(finalMarkdown);
    convertImageCaptions(articleContent);
    highlightCode(articleContent);

    updateReadingTime(finalMarkdown);
    setStoryDate();
    updateMode(selectedMode);
    loadVisualThumbnails();
    setOverallStatus("Published story ready", 100);
    storyKicker.textContent = "Published Story";
    setRunBadge("Completed");
    runEndedAt = performance.now();
    refreshElapsedTimers();

    const downloadUrl = event.download_url
        || (event.run_id
            ? `/api/runs/${encodeURIComponent(event.run_id)}/download`
            : "");
    if (downloadUrl) {
        downloadButton.href = downloadUrl;
        downloadButton.hidden = false;
        downloadButton.setAttribute("aria-disabled", "false");
    }
    copyButton.hidden = false;
    stopButton.hidden = true;

    window.requestAnimationFrame(() => {
        document.getElementById("story").scrollIntoView({
            behavior: "smooth",
            block: "start",
        });
    });
}


function displayError(message) {
    console.warn("Story generation failed:", message);
    runEndedAt = performance.now();
    setRunBadge("Needs attention");
    stopButton.hidden = true;
    topicInput.disabled = false;
    runButton.disabled = false;
    errorText.textContent =
        "Something interrupted the draft. Your topic is saved—please try again.";
    errorBanner.hidden = false;
    setOverallStatus("The run stopped before publishing");
    agentIds.forEach(id => {
        const node = document.querySelector(`[data-agent="${id}"]`);
        if (node?.classList.contains("is-running")) {
            setAgentState(id, "failed", "Run stopped");
        }
    });
    refreshElapsedTimers();
}


function handleEvent(event) {
    switch (event.type) {
        case "run_started":
            runStartedAt = performance.now();
            setRunBadge("Running");
            setOverallStatus("Starting the agent graph...", 2);
            break;
        case "stage":
            handleStage(event);
            break;
        case "routing":
            handleRouting(event);
            break;
        case "research_complete":
            renderSources(event);
            break;
        case "plan":
            renderPlan(event.plan || {});
            break;
        case "section_complete":
            renderWorkerSection(event);
            break;
        case "images_planned":
            renderVisualPlans(event.images);
            if (!event.count) {
                setOverallStatus("No extra visuals needed", 92);
            }
            break;
        case "substage":
            handleSubstage(event);
            break;
        case "final":
            displayFinalResult(event);
            break;
        case "error":
            displayError(event.message);
            break;
        case "done":
            runEndedAt = runEndedAt || performance.now();
            setRunBadge(finalMarkdown ? "Completed" : "Needs attention");
            stopButton.hidden = true;
            topicInput.disabled = false;
            runButton.disabled = false;
            refreshElapsedTimers();
            break;
        default:
            break;
    }
}


function parseSSEChunk(buffer) {
    const blocks = buffer.split(/\r?\n\r?\n/);
    const remaining = blocks.pop() || "";

    blocks.forEach(block => {
        const dataLines = block
            .split(/\r?\n/)
            .filter(line => line.startsWith("data:"))
            .map(line => line.slice(5).replace(/^ /, ""));
        if (!dataLines.length) {
            return;
        }

        try {
            handleEvent(JSON.parse(dataLines.join("\n")));
        } catch (error) {
            console.error("Could not parse agent stream event:", error);
        }
    });
    return remaining;
}


async function executeAgent(topic, signal) {
    const response = await fetch("/api/run", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ topic }),
        signal,
    });

    if (!response.ok) {
        throw new Error(`Story request failed (${response.status}).`);
    }
    if (!response.body) {
        throw new Error("Streaming is not supported by this browser.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        buffer += decoder.decode(value, { stream: true });
        buffer = parseSSEChunk(buffer);
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
        parseSSEChunk(`${buffer}\n\n`);
    }
}


function startStory(topic) {
    if (abortController) {
        abortController.abort();
    }

    const thisRun = ++runToken;
    abortController = new AbortController();
    resetStudio();

    composer.hidden = true;
    workbench.hidden = false;
    story.hidden = false;
    pipelineToggle.hidden = false;
    errorBanner.hidden = true;
    setRunBadge("Running");
    setOverallStatus("Preparing the agent graph...", 0);
    runStartedAt = performance.now();
    setAgentState("router", "running", "Classifying the topic and routing the run");

    const heading = document.createElement("h1");
    heading.textContent = topic;
    articleContent.dataset.title = topic;
    articleContent.appendChild(heading);
    storyKicker.textContent = "Live draft";
    updateReadingTime(topic);
    setStoryDate();

    pipelineHidden = false;
    applyPipelineLayout(mobileLayout.matches);
    stopButton.hidden = false;
    topicInput.disabled = true;
    runButton.disabled = true;

    executeAgent(topic, abortController.signal)
        .catch(error => {
            if (thisRun !== runToken) {
                return;
            }
            if (error.name === "AbortError") {
                runEndedAt = performance.now();
                setRunBadge("Stopped");
                stopButton.hidden = true;
                topicInput.disabled = false;
                runButton.disabled = false;
                setOverallStatus("Generation stopped");
                return;
            }
            displayError(error.message);
        })
        .finally(() => {
            if (thisRun === runToken) {
                stopButton.hidden = true;
                topicInput.disabled = false;
                runButton.disabled = false;
                abortController = null;
            }
        });
}


function resetInterface() {
    runToken += 1;
    if (abortController) {
        abortController.abort();
        abortController = null;
    }
    resetStudio();
    topicInput.value = "";
    topicInput.style.height = "auto";
    topicInput.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
}


runForm.addEventListener("submit", event => {
    event.preventDefault();
    const topic = topicInput.value.trim();
    if (topic.length < 3) {
        topicInput.focus();
        showToast("Add a little more detail to your topic.");
        return;
    }
    startStory(topic);
});

topicInput.addEventListener("input", () => {
    topicInput.style.height = "auto";
    topicInput.style.height = `${Math.min(topicInput.scrollHeight, 220)}px`;
});

document.querySelectorAll("[data-topic]").forEach(button => {
    button.addEventListener("click", () => {
        topicInput.value = button.dataset.topic || "";
        topicInput.dispatchEvent(new Event("input"));
        topicInput.focus();
    });
});

newStoryButton.addEventListener("click", resetInterface);
stopButton.addEventListener("click", () => abortController?.abort());
retryButton.addEventListener("click", () => {
    const topic = topicInput.value.trim();
    if (topic.length >= 3) {
        startStory(topic);
    } else {
        errorBanner.hidden = true;
        topicInput.focus();
    }
});

pipelineToggle.addEventListener("click", togglePipeline);
drawerBackdrop.addEventListener("click", () => {
    if (mobileLayout.matches) {
        applyPipelineLayout(false);
    }
});

window.addEventListener("keydown", event => {
    if (event.key === "Escape" && mobileLayout.matches) {
        applyPipelineLayout(false);
    }
});

window.addEventListener("resize", () => applyPipelineLayout(false));

copyButton.addEventListener("click", async () => {
    if (!finalMarkdown) {
        return;
    }
    try {
        await navigator.clipboard.writeText(finalMarkdown);
        showToast("Copied");
    } catch {
        showToast("Couldn’t copy Markdown");
    }
});

downloadButton.addEventListener("click", event => {
    if (downloadButton.getAttribute("aria-disabled") === "true") {
        event.preventDefault();
    }
});

async function checkHealth() {
    try {
        const response = await fetch("/api/health");
        if (!response.ok) {
            throw new Error("Service unavailable");
        }
        healthDot.classList.add("online");
        healthDot.classList.remove("offline");
        healthText.textContent = "Service online";
    } catch {
        healthDot.classList.remove("online");
        healthDot.classList.add("offline");
        healthText.textContent = "Service offline";
    }
}


function handleLayoutChange() {
    if (!workbench.hidden) {
        applyPipelineLayout(false);
    }
}

if (typeof mobileLayout.addEventListener === "function") {
    mobileLayout.addEventListener("change", handleLayoutChange);
} else {
    mobileLayout.addListener(handleLayoutChange);
}

resetStudio();
checkHealth();
window.setInterval(refreshElapsedTimers, 1000);
