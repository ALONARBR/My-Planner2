"use strict";

const STORAGE_KEY = "planner.tasks";
const SETTINGS_KEY = "planner.settings";
const THEME_KEY = "taskPlanner.theme";
const COMPACT_KEY = "taskPlanner.compactMode";
const UNDO_TIMEOUT = 5000;
const REMINDER_INTERVAL = 30000;
const REMINDER_LEAD_TIME = 10 * 60 * 1000;

let tasks = loadTasks();
let editingTaskId = null;
let audioContext = null;
let settings = loadSettings();

const filters = {
  status: "all",
  priority: "all",
  due: "all",
  category: "all",
  search: ""
};

const taskForm = document.querySelector("#task-form");
const taskList = document.querySelector(".task-list");
const titleInput = document.querySelector("#task-title");
const descriptionInput = document.querySelector("#task-description");
const priorityInput = document.querySelector("#task-priority");
const categoryInput = document.querySelector("#task-category");
const deadlineInput = document.querySelector("#task-deadline");
const taskTimePicker = document.querySelector("#task-time-picker");
const formError = document.querySelector("#form-error");
const currentDate = document.querySelector("#current-date");
const activeCount = document.querySelector("#active-count");
const taskStatus = document.querySelector("#task-status span:last-child");
const statTotal = document.querySelector("#stat-total");
const statActive = document.querySelector("#stat-active");
const statCompleted = document.querySelector("#stat-completed");
const statOverdue = document.querySelector("#stat-overdue");
const statToday = document.querySelector("#stat-today");
const statWeek = document.querySelector("#stat-week");
const progressFill = document.querySelector("#progress-fill");
const progressLabel = document.querySelector("#progress-label");
const toastRegion = document.querySelector("#toast-region");
const searchInput = document.querySelector("#search-input");
const statusFilter = document.querySelector("#status-filter");
const priorityFilter = document.querySelector("#priority-filter");
const dueFilter = document.querySelector("#due-filter");
const categoryFilter = document.querySelector("#category-filter");
const resultsCount = document.querySelector("#results-count");
const notificationsToggle = document.querySelector("#notifications-toggle");
const soundToggle = document.querySelector("#sound-toggle");
const notificationStatus = document.querySelector("#notification-status");
const testSoundButton = document.querySelector("#test-sound-button");
const exportButton = document.querySelector("#export-button");
const importFile = document.querySelector("#import-file");
const importMode = document.querySelector("#import-mode");
const clearCompletedButton = document.querySelector("#clear-completed-button");
const themeToggle = document.querySelector("#theme-toggle");
const themeToggleText = document.querySelector("#theme-toggle-text");
const themeState = document.querySelector("#theme-state");
const compactToggle = document.querySelector("#compact-toggle");
const jumpCreateButton = document.querySelector("#jump-create-button");
const resetFiltersButton = document.querySelector("#reset-filters");
const quickFilterButtons = document.querySelectorAll("[data-quick-filter]");
const heroImage = document.querySelector(".hero-photo img");

const priorityLabels = {
  low: "Низкий",
  medium: "Средний",
  high: "Высокий"
};

function createTaskId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isPlainTask(task) {
  return task
    && typeof task === "object"
    && typeof task.id === "string"
    && typeof task.title === "string";
}

function normalizeTask(task) {
  const dueDate = normalizeDueDateValue(typeof task.dueDate === "string" ? task.dueDate : task.deadline || "");
  const reminder = typeof task.reminder === "string" ? task.reminder : toDatetimeLocalValue(task.reminderAt || "");
  const reminderAt = calculateReminderAt(dueDate, reminder);

  return {
    id: task.id,
    title: task.title,
    description: typeof task.description === "string" ? task.description : "",
    priority: priorityLabels[task.priority] ? task.priority : "medium",
    category: typeof task.category === "string" ? task.category : "",
    dueDate,
    reminder,
    reminderAt,
    reminderSentAt: task.reminderAt === reminderAt && typeof task.reminderSentAt === "string" ? task.reminderSentAt : "",
    completed: Boolean(task.completed),
    createdAt: typeof task.createdAt === "string" ? task.createdAt : new Date().toISOString(),
    updatedAt: typeof task.updatedAt === "string" ? task.updatedAt : ""
  };
}

function loadSettings() {
  try {
    const rawSettings = localStorage.getItem(SETTINGS_KEY);

    if (!rawSettings) {
      return {
        notifications: false,
        sound: false
      };
    }

    const parsedSettings = JSON.parse(rawSettings);
    return {
      notifications: Boolean(parsedSettings.notifications),
      sound: Boolean(parsedSettings.sound)
    };
  } catch (error) {
    localStorage.removeItem(SETTINGS_KEY);
    return {
      notifications: false,
      sound: false
    };
  }
}

function loadTasks() {
  try {
    const rawTasks = localStorage.getItem(STORAGE_KEY);

    if (!rawTasks) {
      return [];
    }

    const parsedTasks = JSON.parse(rawTasks);

    if (!Array.isArray(parsedTasks) || !parsedTasks.every(isPlainTask)) {
      throw new Error("Invalid task storage");
    }

    return parsedTasks.map(normalizeTask);
  } catch (error) {
    localStorage.removeItem(STORAGE_KEY);
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function loadTheme() {
  return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
}

function applyTheme(theme) {
  const isLight = theme === "light";
  document.body.classList.toggle("light-theme", isLight);
  themeToggle.setAttribute("aria-pressed", String(isLight));
  themeToggle.setAttribute("aria-label", isLight ? "Переключить темную тему" : "Переключить светлую тему");
  themeToggleText.textContent = isLight ? "Темная тема" : "Светлая тема";
  themeState.textContent = isLight ? "Светлый режим включен" : "Темный режим включен";
  localStorage.setItem(THEME_KEY, theme);
}

function toggleTheme() {
  applyTheme(document.body.classList.contains("light-theme") ? "dark" : "light");
}

function loadCompactMode() {
  return localStorage.getItem(COMPACT_KEY) === "true";
}

function applyCompactMode(enabled) {
  document.body.classList.toggle("compact-mode", enabled);

  if (compactToggle) {
    compactToggle.setAttribute("aria-pressed", String(enabled));
    compactToggle.setAttribute("aria-label", enabled ? "Выключить компактный режим" : "Включить компактный режим");
    compactToggle.textContent = enabled ? "Подробно" : "Компактно";
  }

  localStorage.setItem(COMPACT_KEY, String(enabled));
}

function toggleCompactMode() {
  applyCompactMode(!document.body.classList.contains("compact-mode"));
}

function initializeHeroFallback() {
  if (!heroImage) {
    return;
  }

  heroImage.addEventListener("error", () => {
    const hero = heroImage.closest(".hero-photo");
    heroImage.remove();

    if (hero) {
      hero.classList.add("is-fallback");
    }
  }, { once: true });
}

function calculateReminderAt(dueDate, reminder) {
  if (reminder) {
    const reminderDate = new Date(reminder);
    return Number.isNaN(reminderDate.getTime()) ? "" : reminderDate.toISOString();
  }

  if (dueDate) {
    const dueDateReminder = new Date(dueDate.includes("T") ? dueDate : `${dueDate}T09:00:00`);
    return Number.isNaN(dueDateReminder.getTime())
      ? ""
      : new Date(dueDateReminder.getTime() - REMINDER_LEAD_TIME).toISOString();
  }

  return "";
}

function toDatetimeLocalValue(value) {
  return value ? value.slice(0, 16) : "";
}

function toTwoDigits(value) {
  return String(value).padStart(2, "0");
}

function normalizeDueDateValue(value) {
  if (!value) {
    return "";
  }

  const candidate = value.includes("T") ? new Date(value) : new Date(`${value}T09:00:00`);
  return Number.isNaN(candidate.getTime()) ? "" : candidate.toISOString();
}

function getDateInputValue(value) {
  return value ? value.slice(0, 10) : "";
}

function getTimeParts(value) {
  if (!value) {
    return {
      hours: "09",
      minutes: "00"
    };
  }

  const localValue = toDatetimeLocalValue(value);
  return {
    hours: localValue.slice(11, 13) || "09",
    minutes: localValue.slice(14, 16) || "00"
  };
}

function buildIsoFromDateAndTime(dateValue, hours, minutes) {
  if (!dateValue) {
    return "";
  }

  const date = new Date(`${dateValue}T${hours}:${minutes}:00`);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function renderCurrentDate() {
  const today = new Date();
  currentDate.dateTime = today.toISOString();
  currentDate.textContent = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(today);
}

function appendInlineMarkdown(parent, text) {
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let cursor = 0;
  let match = pattern.exec(text);

  while (match) {
    if (match.index > cursor) {
      parent.append(document.createTextNode(text.slice(cursor, match.index)));
    }

    const token = match[0];
    let element;

    if (token.startsWith("`")) {
      element = document.createElement("code");
      element.textContent = token.slice(1, -1);
    } else if (token.startsWith("**")) {
      element = document.createElement("strong");
      element.textContent = token.slice(2, -2);
    } else {
      element = document.createElement("em");
      element.textContent = token.slice(1, -1);
    }

    parent.append(element);
    cursor = match.index + token.length;
    match = pattern.exec(text);
  }

  if (cursor < text.length) {
    parent.append(document.createTextNode(text.slice(cursor)));
  }
}

function renderMarkdownSafe(markdownText) {
  const container = document.createElement("div");
  container.className = "markdown-content";

  const lines = markdownText.split(/\r?\n/);
  let list = null;
  let paragraph = null;

  lines.forEach((line) => {
    const listMatch = line.match(/^\s*-\s+(.+)$/);

    if (listMatch) {
      paragraph = null;

      if (!list) {
        list = document.createElement("ul");
        container.append(list);
      }

      const item = document.createElement("li");
      appendInlineMarkdown(item, listMatch[1]);
      list.append(item);
      return;
    }

    list = null;

    if (line.trim() === "") {
      paragraph = null;
      return;
    }

    if (!paragraph) {
      paragraph = document.createElement("p");
      container.append(paragraph);
    } else {
      paragraph.append(document.createElement("br"));
    }

    appendInlineMarkdown(paragraph, line);
  });

  return container;
}

function getPlainText(markdownText) {
  return markdownText
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^\s*-\s+/gm, "")
    .trim();
}

function createMetaChip(text, className = "") {
  const chip = document.createElement("span");
  chip.className = className ? `task-chip ${className}` : "task-chip";
  chip.textContent = text;
  return chip;
}

function parseDueDate(dueDate) {
  if (!dueDate) {
    return null;
  }

  return new Date(dueDate.includes("T") ? dueDate : `${dueDate}T23:59:59`);
}

function isSameDay(firstDate, secondDate) {
  return firstDate.getFullYear() === secondDate.getFullYear()
    && firstDate.getMonth() === secondDate.getMonth()
    && firstDate.getDate() === secondDate.getDate();
}

function isThisWeek(date, now) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 7);

  return date >= start && date < end;
}

function isTaskDueToday(task, now = new Date()) {
  const dueDate = parseDueDate(task.dueDate);
  return Boolean(dueDate && isSameDay(dueDate, now));
}

function isTaskDueThisWeek(task, now = new Date()) {
  const dueDate = parseDueDate(task.dueDate);
  return Boolean(dueDate && isThisWeek(dueDate, now));
}

function isTaskOverdue(task, now = new Date()) {
  const dueDate = parseDueDate(task.dueDate);
  return Boolean(dueDate && !task.completed && dueDate < now);
}

function getDashboardStats() {
  const now = new Date();
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  const overdue = tasks.filter((task) => isTaskOverdue(task, now)).length;
  const today = tasks.filter((task) => {
    const dueDate = parseDueDate(task.dueDate);
    return dueDate && isSameDay(dueDate, now);
  }).length;
  const week = tasks.filter((task) => {
    const dueDate = parseDueDate(task.dueDate);
    return dueDate && isThisWeek(dueDate, now);
  }).length;

  return {
    total,
    active: total - completed,
    completed,
    overdue,
    today,
    week,
    progress: total === 0 ? 0 : Math.round((completed / total) * 100)
  };
}

function getTaskSearchText(task) {
  return [
    task.title,
    getPlainText(task.description),
    task.category,
    priorityLabels[task.priority],
    task.priority
  ].join(" ").toLowerCase();
}

function taskMatchesFilters(task) {
  const query = filters.search.trim().toLowerCase();

  if (query && !getTaskSearchText(task).includes(query)) {
    return false;
  }

  if (filters.status === "active" && task.completed) {
    return false;
  }

  if (filters.status === "completed" && !task.completed) {
    return false;
  }

  if (filters.priority !== "all" && task.priority !== filters.priority) {
    return false;
  }

  if (filters.category !== "all" && task.category !== filters.category) {
    return false;
  }

  if (filters.due === "overdue" && !isTaskOverdue(task)) {
    return false;
  }

  if (filters.due === "today" && !isTaskDueToday(task)) {
    return false;
  }

  if (filters.due === "week" && !isTaskDueThisWeek(task)) {
    return false;
  }

  if (filters.due === "none" && task.dueDate) {
    return false;
  }

  return true;
}

function getPriorityRank(priority) {
  return {
    high: 3,
    medium: 2,
    low: 1
  }[priority] || 0;
}

function getSortGroup(task) {
  if (task.completed) {
    return 4;
  }

  if (isTaskOverdue(task)) {
    return 0;
  }

  if (task.dueDate) {
    return 1;
  }

  return 2;
}

function compareByDeadlineOrCreated(firstTask, secondTask) {
  const firstDue = parseDueDate(firstTask.dueDate);
  const secondDue = parseDueDate(secondTask.dueDate);

  if (firstDue && secondDue) {
    return firstDue - secondDue;
  }

  if (firstDue && !secondDue) {
    return -1;
  }

  if (!firstDue && secondDue) {
    return 1;
  }

  return new Date(secondTask.createdAt) - new Date(firstTask.createdAt);
}

function sortTasks(taskListToSort) {
  return [...taskListToSort].sort((firstTask, secondTask) => {
    const firstGroup = getSortGroup(firstTask);
    const secondGroup = getSortGroup(secondTask);

    if (firstGroup !== secondGroup) {
      return firstGroup - secondGroup;
    }

    if (firstGroup === 1) {
      const priorityDiff = getPriorityRank(secondTask.priority) - getPriorityRank(firstTask.priority);

      if (priorityDiff !== 0) {
        return priorityDiff;
      }
    }

    return compareByDeadlineOrCreated(firstTask, secondTask);
  });
}

function getVisibleTasks() {
  return sortTasks(tasks.filter(taskMatchesFilters));
}

function createEmptyState() {
  const item = document.createElement("li");
  item.className = "empty-state";

  const title = document.createElement("strong");
  title.textContent = tasks.length === 0 ? "Задач пока нет" : "Ничего не найдено";

  const text = document.createElement("span");
  text.textContent = tasks.length === 0
    ? "Добавьте первую задачу через форму ниже."
    : "Измените поисковый запрос или сбросьте часть фильтров.";

  item.append(title, text);
  return item;
}

function getCategories() {
  return [...new Set(tasks.map((task) => task.category).filter(Boolean))]
    .sort((first, second) => first.localeCompare(second, "ru"));
}

function renderCategoryFilter() {
  const currentValue = categoryFilter.value;
  categoryFilter.replaceChildren();

  const allOption = document.createElement("option");
  allOption.value = "all";
  allOption.textContent = "Все категории";
  categoryFilter.append(allOption);

  getCategories().forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categoryFilter.append(option);
  });

  categoryFilter.value = [...categoryFilter.options].some((option) => option.value === currentValue)
    ? currentValue
    : "all";
  filters.category = categoryFilter.value;
}

function getQuickFilterKey() {
  if (filters.search.trim() || filters.priority !== "all" || filters.category !== "all") {
    return "";
  }

  if (filters.due === "today" && filters.status === "all") {
    return "today";
  }

  if (filters.due === "overdue" && filters.status === "all") {
    return "overdue";
  }

  if (filters.due === "week" && filters.status === "all") {
    return "week";
  }

  if (filters.due === "none" && filters.status === "all") {
    return "no-deadline";
  }

  if (filters.status === "active" && filters.due === "all") {
    return "active";
  }

  if (filters.status === "completed" && filters.due === "all") {
    return "completed";
  }

  if (filters.status === "all" && filters.due === "all") {
    return "all";
  }

  return "";
}

function updateQuickNavState() {
  const currentKey = getQuickFilterKey();

  quickFilterButtons.forEach((button) => {
    const isActive = button.dataset.quickFilter === currentKey;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function updateFilterStyles() {
  searchInput.classList.toggle("is-active", filters.search.trim() !== "");
  statusFilter.classList.toggle("is-active", filters.status !== "all");
  priorityFilter.classList.toggle("is-active", filters.priority !== "all");
  dueFilter.classList.toggle("is-active", filters.due !== "all");
  categoryFilter.classList.toggle("is-active", filters.category !== "all");
  updateQuickNavState();
}

function setFilterValues({ status = "all", priority = "all", due = "all", category = "all", search = "" } = {}) {
  searchInput.value = search;
  statusFilter.value = status;
  priorityFilter.value = priority;
  dueFilter.value = due;
  categoryFilter.value = category;
  syncFiltersFromControls();
}

function applyQuickFilter(filterKey) {
  const quickFilters = {
    all: { status: "all", due: "all" },
    today: { status: "all", due: "today" },
    overdue: { status: "all", due: "overdue" },
    week: { status: "all", due: "week" },
    active: { status: "active", due: "all" },
    completed: { status: "completed", due: "all" },
    "no-deadline": { status: "all", due: "none" }
  };

  setFilterValues({
    ...(quickFilters[filterKey] || quickFilters.all),
    priority: "all",
    category: "all",
    search: ""
  });
}

function resetFilters() {
  setFilterValues();
}

function updateDashboard() {
  const stats = getDashboardStats();

  statTotal.textContent = stats.total;
  statActive.textContent = stats.active;
  statCompleted.textContent = stats.completed;
  statOverdue.textContent = stats.overdue;
  statToday.textContent = stats.today;
  statWeek.textContent = stats.week;
  progressFill.style.width = `${stats.progress}%`;
  progressLabel.textContent = `${stats.progress}%`;
  activeCount.textContent = `${stats.active} активных`;
  taskStatus.textContent = stats.total > 0 ? `${stats.active} активных` : "Пустой список";
}

function createDescription(task) {
  const wrap = document.createElement("div");
  wrap.className = "description-wrap";
  const markdown = renderMarkdownSafe(task.description);
  wrap.append(markdown);

  const linesCount = task.description.split(/\r?\n/).length;

  if (linesCount > 5) {
    wrap.classList.add("is-collapsed");

    const button = document.createElement("button");
    button.className = "expand-button";
    button.type = "button";
    button.textContent = "Показать полностью";
    button.addEventListener("click", () => {
      const isCollapsed = wrap.classList.toggle("is-collapsed");
      button.textContent = isCollapsed ? "Показать полностью" : "Свернуть";
    });

    wrap.append(button);
  }

  return wrap;
}

function showToast(message, action) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");

  const text = document.createElement("p");
  text.className = "toast-message";
  text.textContent = message;
  toast.append(text);

  let timerId;

  function closeToast() {
    clearTimeout(timerId);
    toast.classList.add("is-hiding");
    setTimeout(() => {
      toast.remove();
    }, 180);
  }

  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      action.onClick();
      closeToast();
    });
    toast.append(button);
  }

  toastRegion.append(toast);
  timerId = setTimeout(closeToast, UNDO_TIMEOUT);

  return closeToast;
}

function canUseNotifications() {
  return "Notification" in window;
}

function canRequestNotifications() {
  return canUseNotifications() && (window.isSecureContext || window.location.protocol === "file:");
}

function updateNotificationUi() {
  const permission = canUseNotifications() ? Notification.permission : "unsupported";
  notificationsToggle.checked = settings.notifications && permission === "granted";
  notificationsToggle.disabled = !canRequestNotifications() || permission === "denied";

  if (!canUseNotifications()) {
    notificationStatus.textContent = "Уведомления недоступны";
  } else if (!canRequestNotifications()) {
    notificationStatus.textContent = "Нужен localhost или HTTPS";
  } else if (permission === "denied") {
    notificationStatus.textContent = "Уведомления запрещены";
  } else if (settings.notifications && permission === "granted") {
    notificationStatus.textContent = "Уведомления включены";
  } else {
    notificationStatus.textContent = "Уведомления выключены";
  }
}

function sendBrowserNotification(title, body) {
  if (!settings.notifications || !canUseNotifications() || Notification.permission !== "granted") {
    return;
  }

  try {
    new Notification(title, {
      body,
      icon: "assets/planner-hero.png"
    });
  } catch (error) {
    settings.notifications = false;
    saveSettings();
    updateNotificationUi();
  }
}

function getAudioContext() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;

  if (!AudioContextConstructor) {
    return null;
  }

  if (!audioContext) {
    audioContext = new AudioContextConstructor();
  }

  return audioContext;
}

function playChime(context, startTime, frequencies, duration = 0.34) {
  frequencies.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const delay = index * 0.035;
    const noteStart = startTime + delay;
    const noteEnd = noteStart + duration;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, noteStart);
    gain.gain.setValueAtTime(0.0001, noteStart);
    gain.gain.exponentialRampToValueAtTime(0.075, noteStart + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(noteStart);
    oscillator.stop(noteEnd + 0.03);
  });
}

function playSound(type = "action") {
  if (!settings.sound) {
    return;
  }

  const context = getAudioContext();

  if (!context) {
    return;
  }

  const chimes = {
    add: [523.25, 659.25, 783.99],
    delete: [392.00, 329.63],
    reminder: [659.25, 880.00, 1046.50],
    action: [523.25, 659.25, 880.00]
  };
  const frequencies = chimes[type] || chimes.action;

  function startChime() {
    playChime(context, context.currentTime + 0.01, frequencies);
  }

  if (context.state === "suspended") {
    context.resume()
      .then(startChime)
      .catch(() => {
        showToast("Браузер заблокировал запуск звука");
      });
    return;
  }

  startChime();
}

function initializeSettingsUi() {
  soundToggle.checked = settings.sound;
  updateNotificationUi();
}

function exportTasks() {
  const backup = {
    exportedAt: new Date().toISOString(),
    tasks
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "tasks-backup.json";
  link.click();
  URL.revokeObjectURL(url);
  showToast("Файл экспорта создан");
}

function parseImportedTasks(text) {
  const parsed = JSON.parse(text);
  const importedTasks = Array.isArray(parsed) ? parsed : parsed.tasks;

  if (!Array.isArray(importedTasks) || !importedTasks.every(isPlainTask)) {
    throw new Error("Invalid import file");
  }

  return importedTasks.map(normalizeTask);
}

function mergeImportedTasks(importedTasks) {
  const currentIds = new Set(tasks.map((task) => task.id));
  const mergedTasks = [...tasks];

  importedTasks.forEach((task) => {
    mergedTasks.push(currentIds.has(task.id) ? { ...task, id: createTaskId() } : task);
  });

  return mergedTasks;
}

function importTasksFromFile(file) {
  if (!file) {
    return;
  }

  const reader = new FileReader();

  reader.addEventListener("load", () => {
    try {
      const importedTasks = parseImportedTasks(String(reader.result || ""));
      tasks = importMode.value === "replace" ? importedTasks : mergeImportedTasks(importedTasks);
      editingTaskId = null;
      saveAndRender();
      showToast(`Импортировано задач: ${importedTasks.length}`);
    } catch (error) {
      showToast("Файл импорта поврежден или имеет неверный формат");
    } finally {
      importFile.value = "";
    }
  });

  reader.addEventListener("error", () => {
    showToast("Не удалось прочитать файл импорта");
    importFile.value = "";
  });

  reader.readAsText(file);
}

function clearCompletedTasks() {
  const removedTasks = tasks.filter((task) => task.completed);

  if (removedTasks.length === 0) {
    showToast("Выполненных задач нет");
    return;
  }

  tasks = tasks.filter((task) => !task.completed);
  editingTaskId = null;
  saveAndRender();
  playSound("delete");

  showToast(`Удалено выполненных задач: ${removedTasks.length}`, {
    label: "Отменить",
    onClick: () => {
      tasks = [...tasks, ...removedTasks];
      saveAndRender();
    }
  });
}

function handleReminder(task) {
  task.reminderSentAt = new Date().toISOString();
  saveTasks();
  showToast(`Напоминание: ${task.title}`);
  sendBrowserNotification("My Planner", `Через 10 минут дедлайн: ${task.title}`);
  playSound("reminder");
}

function checkReminders() {
  const now = Date.now();

  tasks
    .filter((task) => task.reminderAt && !task.completed && !task.reminderSentAt)
    .forEach((task) => {
      const reminderTime = new Date(task.reminderAt).getTime();

      if (!Number.isNaN(reminderTime) && reminderTime <= now) {
        handleReminder(task);
      }
    });
}

function saveAndRender() {
  saveTasks();
  renderTasks();
}

function syncFiltersFromControls() {
  filters.search = searchInput.value;
  filters.status = statusFilter.value;
  filters.priority = priorityFilter.value;
  filters.due = dueFilter.value;
  filters.category = categoryFilter.value;
  updateFilterStyles();
  renderTasks();
}

function toggleTaskCompleted(taskId, completed) {
  const task = tasks.find((item) => item.id === taskId);

  if (!task) {
    return;
  }

  task.completed = completed;
  task.updatedAt = new Date().toISOString();
  saveAndRender();
}

function startEditing(taskId) {
  editingTaskId = taskId;
  renderTasks();
}

function cancelEditing() {
  editingTaskId = null;
  renderTasks();
}

function updateTaskFromForm(task, form) {
  const title = form.elements.title.value.trim();

  if (!title) {
    const error = form.querySelector(".form-error");
    error.textContent = "Введите название задачи.";
    form.elements.title.focus();
    return false;
  }

  task.title = title;
  task.description = form.elements.description.value.trim();
  task.priority = form.elements.priority.value;
  task.category = form.elements.category.value.trim();
  const previousReminderAt = task.reminderAt;
  const timePicker = form.querySelector(".time-picker");
  const time = getTimePickerValue(timePicker);
  task.dueDate = buildIsoFromDateAndTime(form.elements.dueDate.value, time.hours, time.minutes);
  task.reminder = "";
  task.reminderAt = calculateReminderAt(task.dueDate, "");
  task.reminderSentAt = previousReminderAt === task.reminderAt ? task.reminderSentAt : "";
  task.updatedAt = new Date().toISOString();
  return true;
}

function createField(labelText, control) {
  const label = document.createElement("label");
  label.className = "field";

  const labelSpan = document.createElement("span");
  labelSpan.textContent = labelText;

  label.append(labelSpan, control);
  return label;
}

function createInput(type, name, value) {
  const input = document.createElement("input");
  input.type = type;
  input.name = name;
  input.value = value;
  return input;
}

function getWheelValue(wheel) {
  updateWheelSelection(wheel);
  const selected = wheel.querySelector(".time-option.is-selected");
  return selected ? selected.dataset.value : "00";
}

function updateWheelSelection(wheel) {
  const options = [...wheel.querySelectorAll(".time-option")];
  const wheelCenter = wheel.getBoundingClientRect().top + (wheel.clientHeight / 2);
  let selectedOption = options[0];
  let shortestDistance = Number.POSITIVE_INFINITY;

  options.forEach((option) => {
    const optionRect = option.getBoundingClientRect();
    const optionCenter = optionRect.top + (optionRect.height / 2);
    const distance = Math.abs(optionCenter - wheelCenter);

    if (distance < shortestDistance) {
      shortestDistance = distance;
      selectedOption = option;
    }
  });

  options.forEach((option) => {
    option.classList.toggle("is-selected", option === selectedOption);
  });
}

function scrollWheelToValue(wheel, value) {
  const option = wheel.querySelector(`[data-value="${value}"]`);

  if (!option) {
    return;
  }

  wheel.scrollTop = option.offsetTop - ((wheel.clientHeight - option.offsetHeight) / 2);
  updateWheelSelection(wheel);
}

function fillTimeWheel(wheel, maxValue) {
  for (let index = 0; index <= maxValue; index += 1) {
    const option = document.createElement("div");
    option.className = "time-option";
    option.dataset.value = toTwoDigits(index);
    option.textContent = toTwoDigits(index);
    option.addEventListener("click", () => {
      scrollWheelToValue(wheel, option.dataset.value);
    });
    wheel.append(option);
  }

  wheel.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }

    event.preventDefault();
    updateWheelSelection(wheel);

    const options = [...wheel.querySelectorAll(".time-option")];
    const currentIndex = options.findIndex((option) => option.classList.contains("is-selected"));
    const nextIndex = event.key === "ArrowDown"
      ? Math.min(currentIndex + 1, options.length - 1)
      : Math.max(currentIndex - 1, 0);

    scrollWheelToValue(wheel, options[nextIndex].dataset.value);
  });

  wheel.addEventListener("scroll", () => {
    window.clearTimeout(wheel.dataset.snapTimer);
    wheel.dataset.snapTimer = window.setTimeout(() => {
      updateWheelSelection(wheel);
    }, 120);
  });
}

function initializeTimePicker(picker, value = "") {
  const hoursWheel = picker.querySelector('[data-unit="hours"]');
  const minutesWheel = picker.querySelector('[data-unit="minutes"]');

  if (!hoursWheel.children.length) {
    fillTimeWheel(hoursWheel, 23);
    fillTimeWheel(minutesWheel, 59);
  }

  const parts = getTimeParts(value);
  scrollWheelToValue(hoursWheel, parts.hours);
  scrollWheelToValue(minutesWheel, parts.minutes);
}

function setTimePickerEnabled(picker, enabled) {
  picker.classList.toggle("is-disabled", !enabled);
  picker.querySelectorAll(".time-wheel").forEach((wheel) => {
    wheel.tabIndex = enabled ? 0 : -1;
    wheel.setAttribute("aria-disabled", String(!enabled));
  });
}

function getTimePickerValue(picker) {
  return {
    hours: getWheelValue(picker.querySelector('[data-unit="hours"]')),
    minutes: getWheelValue(picker.querySelector('[data-unit="minutes"]'))
  };
}

function createPrioritySelect(value) {
  const select = document.createElement("select");
  select.name = "priority";

  Object.entries(priorityLabels).forEach(([priority, label]) => {
    const option = document.createElement("option");
    option.value = priority;
    option.textContent = label;
    option.selected = priority === value;
    select.append(option);
  });

  return select;
}

function createEditForm(task) {
  const form = document.createElement("form");
  form.className = "edit-form";
  form.noValidate = true;

  const title = createInput("text", "title", task.title);
  title.required = true;
  const titleField = createField("Название", title);
  titleField.classList.add("field-wide");

  const description = document.createElement("textarea");
  description.name = "description";
  description.rows = 5;
  description.value = task.description;
  const descriptionField = createField("Описание", description);
  descriptionField.classList.add("field-wide");

  const category = createInput("text", "category", task.category);
  const dueDate = createInput("date", "dueDate", getDateInputValue(task.dueDate));
  const timePicker = document.createElement("div");
  timePicker.className = "time-picker";
  timePicker.setAttribute("aria-label", "Выбор времени дедлайна");
  timePicker.append(
    Object.assign(document.createElement("div"), {
      className: "time-wheel"
    }),
    Object.assign(document.createElement("span"), {
      className: "time-separator",
      textContent: ":"
    }),
    Object.assign(document.createElement("div"), {
      className: "time-wheel"
    })
  );
  timePicker.children[0].dataset.unit = "hours";
  timePicker.children[0].tabIndex = 0;
  timePicker.children[0].setAttribute("aria-label", "Часы");
  timePicker.children[1].setAttribute("aria-hidden", "true");
  timePicker.children[2].dataset.unit = "minutes";
  timePicker.children[2].tabIndex = 0;
  timePicker.children[2].setAttribute("aria-label", "Минуты");
  initializeTimePicker(timePicker, task.dueDate);
  setTimePickerEnabled(timePicker, Boolean(dueDate.value));

  dueDate.addEventListener("change", () => {
    setTimePickerEnabled(timePicker, Boolean(dueDate.value));
  });

  const error = document.createElement("p");
  error.className = "form-error";
  error.setAttribute("role", "alert");
  error.setAttribute("aria-live", "polite");

  const actions = document.createElement("div");
  actions.className = "edit-actions";

  const cancelButton = document.createElement("button");
  cancelButton.className = "ghost-button";
  cancelButton.type = "button";
  cancelButton.textContent = "Отмена";
  cancelButton.addEventListener("click", cancelEditing);

  const saveButton = document.createElement("button");
  saveButton.type = "submit";
  saveButton.textContent = "Сохранить";
  actions.append(cancelButton, saveButton);

  form.append(
    titleField,
    descriptionField,
    createField("Приоритет", createPrioritySelect(task.priority)),
    createField("Категория", category),
    createField("Дедлайн", dueDate),
    createField("Время дедлайна", timePicker),
    error,
    actions
  );

  function submitEdit() {
    if (!updateTaskFromForm(task, form)) {
      return;
    }

    editingTaskId = null;
    saveAndRender();
    showToast("Задача обновлена");
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitEdit();
  });

  form.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      submitEdit();
    }

    if (event.key === "Escape") {
      cancelEditing();
    }
  });

  return form;
}

function duplicateTask(taskId) {
  const task = tasks.find((item) => item.id === taskId);

  if (!task) {
    return;
  }

  tasks.push({
    ...task,
    id: createTaskId(),
    title: `${task.title} — копия`,
    completed: false,
    reminderSentAt: "",
    createdAt: new Date().toISOString(),
    updatedAt: ""
  });

  saveAndRender();
  showToast("Создана копия задачи");
  playSound("add");
}

function formatDueLabel(dueDateValue) {
  const dueDate = parseDueDate(dueDateValue);

  if (!dueDate) {
    return "";
  }

  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  const time = new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(dueDate);

  if (isSameDay(dueDate, now)) {
    return `Сегодня, ${time}`;
  }

  if (isSameDay(dueDate, tomorrow)) {
    return `Завтра, ${time}`;
  }

  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(dueDate);
}

function deleteTask(taskId, card) {
  const taskIndex = tasks.findIndex((task) => task.id === taskId);

  if (taskIndex === -1) {
    return;
  }

  const [removedTask] = tasks.splice(taskIndex, 1);
  editingTaskId = editingTaskId === taskId ? null : editingTaskId;
  saveTasks();
  updateDashboard();
  playSound("delete");
  card.classList.add("is-removing");

  setTimeout(() => {
    renderTasks();
    showToast("Задача удалена", {
      label: "Отменить",
      onClick: () => {
        tasks.splice(Math.min(taskIndex, tasks.length), 0, removedTask);
        saveAndRender();
      }
    });
  }, 220);
}

function createTaskView(task, item, overdue) {
  const main = document.createElement("div");
  main.className = "task-main";

  const checkbox = document.createElement("input");
  checkbox.className = "task-checkbox";
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.setAttribute("aria-label", `Отметить задачу "${task.title}" выполненной`);
  checkbox.addEventListener("change", () => {
    toggleTaskCompleted(task.id, checkbox.checked);
  });

  const content = document.createElement("div");
  content.className = "task-content";

  const titleRow = document.createElement("div");
  titleRow.className = "task-title-row";

  const title = document.createElement("h3");
  title.textContent = task.title;

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const duplicateButton = document.createElement("button");
  duplicateButton.className = "icon-button";
  duplicateButton.type = "button";
  duplicateButton.textContent = "Копия";
  duplicateButton.addEventListener("click", () => {
    duplicateTask(task.id);
  });

  const editButton = document.createElement("button");
  editButton.className = "icon-button";
  editButton.type = "button";
  editButton.textContent = "Редактировать";
  editButton.addEventListener("click", () => {
    startEditing(task.id);
  });

  const deleteButton = document.createElement("button");
  deleteButton.className = "danger-button";
  deleteButton.type = "button";
  deleteButton.textContent = "Удалить";
  deleteButton.addEventListener("click", () => {
    deleteTask(task.id, item);
  });

  actions.append(duplicateButton, editButton, deleteButton);
  titleRow.append(title, actions);
  content.append(titleRow);

  if (task.description) {
    content.append(createDescription(task));
  }

  const meta = document.createElement("div");
  meta.className = "task-meta";
  meta.append(createMetaChip(`Приоритет: ${priorityLabels[task.priority]}`, `priority-${task.priority}`));

  if (task.category) {
    meta.append(createMetaChip(`Категория: ${task.category}`, "category-chip"));
  }

  if (task.dueDate) {
    meta.append(createMetaChip(`Дедлайн: ${formatDueLabel(task.dueDate)}`));
  }

  if (task.reminderAt) {
    meta.append(createMetaChip(`Напоминание: ${task.reminderAt.slice(0, 16).replace("T", " ")}`));
  }

  if (overdue) {
    meta.append(createMetaChip("Просрочено", "overdue-chip"));
  }

  content.append(meta);
  main.append(checkbox, content);
  return main;
}

function renderTasks() {
  taskList.replaceChildren();
  renderCategoryFilter();
  updateFilterStyles();

  const visibleTasks = getVisibleTasks();
  resultsCount.textContent = `${visibleTasks.length} найдено`;

  if (visibleTasks.length === 0) {
    taskList.append(createEmptyState());
    updateDashboard();
    return;
  }

  visibleTasks.forEach((task) => {
    const overdue = isTaskOverdue(task);
    const item = document.createElement("li");
    item.className = "task-card";
    item.classList.toggle("is-completed", task.completed);
    item.classList.toggle("is-overdue", overdue);

    if (editingTaskId === task.id) {
      item.append(createEditForm(task));
    } else {
      item.append(createTaskView(task, item, overdue));
    }

    taskList.append(item);
  });

  updateDashboard();
}

[searchInput, statusFilter, priorityFilter, dueFilter, categoryFilter].forEach((control) => {
  control.addEventListener("input", syncFiltersFromControls);
  control.addEventListener("change", syncFiltersFromControls);
});

deadlineInput.addEventListener("change", () => {
  setTimePickerEnabled(taskTimePicker, Boolean(deadlineInput.value));
});

notificationsToggle.addEventListener("change", async () => {
  if (!notificationsToggle.checked) {
    settings.notifications = false;
    saveSettings();
    updateNotificationUi();
    return;
  }

  if (!canRequestNotifications()) {
    settings.notifications = false;
    showToast("Откройте приложение через localhost или HTTPS для browser notifications");
    updateNotificationUi();
    return;
  }

  try {
    const permission = await Notification.requestPermission();
    settings.notifications = permission === "granted";
    saveSettings();
    updateNotificationUi();

    if (permission === "granted") {
      sendBrowserNotification("My Planner", "Browser notifications включены");
    } else {
      showToast("Разрешение на уведомления не выдано");
    }
  } catch (error) {
    settings.notifications = false;
    saveSettings();
    updateNotificationUi();
    showToast("Не удалось включить уведомления");
  }
});

soundToggle.addEventListener("change", () => {
  settings.sound = soundToggle.checked;
  saveSettings();
  playSound("action");
});

testSoundButton.addEventListener("click", () => {
  if (!settings.sound) {
    settings.sound = true;
    soundToggle.checked = true;
    saveSettings();
  }

  playSound("action");
});

exportButton.addEventListener("click", exportTasks);

importFile.addEventListener("change", () => {
  importTasksFromFile(importFile.files[0]);
});

clearCompletedButton.addEventListener("click", clearCompletedTasks);

themeToggle.addEventListener("click", toggleTheme);

if (compactToggle) {
  compactToggle.addEventListener("click", toggleCompactMode);
}

if (jumpCreateButton) {
  jumpCreateButton.addEventListener("click", () => {
    titleInput.focus();
    document.querySelector("#task-form-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

if (resetFiltersButton) {
  resetFiltersButton.addEventListener("click", resetFilters);
}

quickFilterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    applyQuickFilter(button.dataset.quickFilter);
  });
});

document.addEventListener("keydown", (event) => {
  const isModifier = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();

  if (event.key === "Escape" && editingTaskId) {
    cancelEditing();
  }

  if (isModifier && key === "k") {
    event.preventDefault();
    searchInput.focus();
    searchInput.select();
  }

  if (isModifier && key === "n") {
    event.preventDefault();
    titleInput.focus();
    document.querySelector("#task-form-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();

  if (!title) {
    formError.textContent = "Введите название задачи.";
    titleInput.focus();
    return;
  }

  formError.textContent = "";

  const dueDate = deadlineInput.value;
  const time = getTimePickerValue(taskTimePicker);
  const dueDateIso = buildIsoFromDateAndTime(dueDate, time.hours, time.minutes);

  tasks.push({
    id: createTaskId(),
    title,
    description: descriptionInput.value.trim(),
    priority: priorityInput.value,
    category: categoryInput.value.trim(),
    dueDate: dueDateIso,
    reminder: "",
    reminderAt: calculateReminderAt(dueDateIso, ""),
    reminderSentAt: "",
    completed: false,
    createdAt: new Date().toISOString(),
    updatedAt: ""
  });

  taskForm.reset();
  priorityInput.value = "medium";
  initializeTimePicker(taskTimePicker);
  setTimePickerEnabled(taskTimePicker, false);
  saveAndRender();
  playSound("add");
});

applyTheme(loadTheme());
applyCompactMode(loadCompactMode());
initializeHeroFallback();
initializeTimePicker(taskTimePicker);
setTimePickerEnabled(taskTimePicker, Boolean(deadlineInput.value));
initializeSettingsUi();
renderCurrentDate();
renderTasks();
checkReminders();
setInterval(checkReminders, REMINDER_INTERVAL);
