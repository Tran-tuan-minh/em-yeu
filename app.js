(() => {
    "use strict";

    const questions = window.QUIZ_QUESTIONS;
    if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error("Không tải được ngân hàng câu hỏi.");
    }
    if (questions.some((question) => {
        const optionIds = question.options.map((option) => option.id);
        return !question.prompt || !question.topic ||
            !["AB", "ABCD"].includes(optionIds.join("")) ||
            optionIds.filter((id) => id === question.answer).length !== 1;
    })) {
        throw new Error("Ngân hàng câu hỏi có câu thiếu lựa chọn hoặc đáp án không hợp lệ.");
    }

    const questionById = new Map(questions.map((question) => [question.id, question]));
    const topicLabels = {
        foundation: "Khái quát và tư tưởng chính trị",
        "marx-ho-chi-minh": "Chủ nghĩa Mác – Lênin và tư tưởng Hồ Chí Minh",
        "political-power": "Quyền lực và hệ thống chính trị",
        leadership: "Thủ lĩnh chính trị",
        economy: "Chính trị và kinh tế",
        culture: "Văn hóa chính trị",
        international: "Chính trị quốc tế và định hướng xã hội chủ nghĩa"
    };
    const topics = [...new Set(questions.map((question) => question.topic))]
        .map((id) => ({ id, label: topicLabels[id] || id }));
    const topicById = new Map(topics.map((topic) => [topic.id, topic]));
    const topicFor = (id) => topicById.get(questionById.get(id)?.topic);
    const storageKey = "trac-nghiem-chinh-tri-progress-v1";
    const themeKey = "trac-nghiem-chinh-tri-theme";
    const draftStorageKey = "trac-nghiem-chinh-tri-draft-v1";
    const fontSizeStorageKey = "trac-nghiem-chinh-tri-font-size-v1";
    const autoAdvanceStorageKey = "trac-nghiem-chinh-tri-auto-advance-v1";
    const musicTracks = {
        totoro: {
            source: "music/totoro.mp3",
            dataSource: window.MUSIC_TRACK_DATA?.totoro,
            label: "Totoro"
        },
        kiki: {
            source: "music/kiki-music-box.mp3",
            dataSource: window.MUSIC_TRACK_DATA?.kiki,
            label: "Kiki"
        }
    };
    const defaultProgress = () => ({ bookmarks: [], answered: {}, attempts: [] });
    let musicRequestId = 0;
    let pendingMusicTrack = null;

    const elements = {
        root: document.documentElement,
        status: document.querySelector("#app-status"),
        home: document.querySelector("#home-view"),
        gallery: document.querySelector("#story-gallery"),
        quiz: document.querySelector("#quiz-view"),
        results: document.querySelector("#results-view"),
        topic: document.querySelector("#topic-filter"),
        count: document.querySelector("#question-count"),
        minutes: document.querySelector("#exam-minutes"),
        shuffleQuestions: document.querySelector("#shuffle-questions"),
        shuffleOptions: document.querySelector("#shuffle-options"),
        answeredCount: document.querySelector("#answered-count"),
        overallProgress: document.querySelector("#overall-progress"),
        overallProgressTrack: document.querySelector("#overall-progress").parentElement,
        accuracy: document.querySelector("#accuracy-label"),
        lastResult: document.querySelector("#last-result-label"),
        wrongCount: document.querySelector("#wrong-count"),
        bookmarkCount: document.querySelector("#bookmark-count"),
        wrongStart: document.querySelector('[data-start="wrong"]'),
        bookmarksStart: document.querySelector('[data-start="bookmarks"]'),
        themeButton: document.querySelector("#theme-toggle"),
        themeIcon: document.querySelector("#theme-icon"),
        themeLabel: document.querySelector("#theme-label"),
        musicButtons: [...document.querySelectorAll("[data-music-track]")],
        musicStatus: document.querySelector("#music-status"),
        musicVolume: document.querySelector("#music-volume"),
        audio: document.querySelector("#background-audio"),
        themeColor: document.querySelector('meta[name="theme-color"]'),
        setupForm: document.querySelector("#setup-form"),
        heroTotal: document.querySelector("#hero-question-total"),
        progressTotal: document.querySelector("#progress-question-total"),
        progressTitleTotal: document.querySelector("#progress-title-total"),
        footerTotal: document.querySelector("#footer-question-count"),
        sessionMode: document.querySelector("#session-mode"),
        timer: document.querySelector("#timer"),
        counter: document.querySelector("#question-counter"),
        sessionProgress: document.querySelector("#session-progress"),
        sessionProgressTrack: document.querySelector("#session-progress").parentElement,
        topicLabel: document.querySelector("#question-topic"),
        number: document.querySelector("#question-number"),
        prompt: document.querySelector("#question-text"),
        options: document.querySelector("#answer-options"),
        feedback: document.querySelector("#answer-feedback"),
        bookmarkButton: document.querySelector("#bookmark-button"),
        bookmarkLabel: document.querySelector("#bookmark-label"),
        previous: document.querySelector("#previous-question"),
        next: document.querySelector("#next-question"),
        finishExam: document.querySelector("#finish-exam"),
        score: document.querySelector("#score-value"),
        scorePercent: document.querySelector("#score-percent"),
        scoreCaption: document.querySelector("#score-caption"),
        reviewList: document.querySelector("#review-list"),
        reviewMissed: document.querySelector("#review-missed"),
        resumeDraft: document.querySelector("#resume-draft"),
        topicProgress: document.querySelector("#topic-progress"),
        resetProgress: document.querySelector("#reset-progress"),
        exportProgress: document.querySelector("#export-progress"),
        importProgress: document.querySelector("#import-progress"),
        importFile: document.querySelector("#import-file"),
        topicStats: document.querySelector("#result-topic-list"),
        reviewFilter: document.querySelector("#review-filter"),
        resultDuration: document.querySelector("#result-duration"),
        newSameConfig: document.querySelector("#new-same-config"),
        questionNav: document.querySelector("#question-nav"),
        autoAdvance: document.querySelector("#auto-advance"),
        fontSmaller: document.querySelector("#font-smaller"),
        fontLarger: document.querySelector("#font-larger"),
        confirmation: document.querySelector("#app-confirmation"),
        confirmationTitle: document.querySelector("#confirmation-title"),
        confirmationMessage: document.querySelector("#confirmation-message"),
        confirmationCancel: document.querySelector("#confirmation-cancel"),
        confirmationAccept: document.querySelector("#confirmation-accept")
    };

    let progress = defaultProgress();
    let canPersist = true;
    let session = null;
    let timerId = null;
    let autoAdvanceTimer = null;
    let unfinishedDraft = null;
    let latestResultRows = [];
    let lastSessionConfig = null;
    let confirmationResolver = null;
    let fontSizeStep = 2;
    const questionFontSizes = [1.125, 1.25, 1.375, 1.5, 1.625];

    function showStorageError(message) {
        elements.status.textContent = message;
        canPersist = false;
    }

    function loadProgress() {
        try {
            const raw = localStorage.getItem(storageKey);
            if (!raw) return defaultProgress();
            const saved = JSON.parse(raw);
            if (!saved || typeof saved !== "object" || !Array.isArray(saved.bookmarks) ||
                !saved.answered || typeof saved.answered !== "object" || Array.isArray(saved.answered) ||
                !Array.isArray(saved.attempts)) {
                showStorageError("Không đọc được dữ liệu tiến độ đã lưu; lượt học mới vẫn hoạt động bình thường.");
                return defaultProgress();
            }
            return saved;
        } catch (error) {
            showStorageError("Trình duyệt không cho phép đọc tiến độ đã lưu. Bạn vẫn có thể làm bài trong phiên này.");
            return defaultProgress();
        }
    }

    function saveProgress() {
        if (!canPersist) return;
        try {
            localStorage.setItem(storageKey, JSON.stringify(progress));
        } catch (error) {
            showStorageError("Không thể lưu tiến độ trên thiết bị này. Bài làm hiện tại vẫn tiếp tục được.");
        }
    }

    function updateResumeButton() {
        elements.resumeDraft.hidden = !unfinishedDraft;
        if (unfinishedDraft) {
            elements.resumeDraft.textContent =
                `Tiếp tục lượt dở · câu ${unfinishedDraft.index + 1}/${unfinishedDraft.ids.length}`;
        }
    }

    function serializeSession() {
        return {
            version: 1,
            mode: session.mode,
            ids: session.ids,
            index: session.index,
            choices: session.choices,
            submitted: [...session.submitted],
            choiceOrder: session.choiceOrder,
            endsAt: session.endsAt,
            startedAt: session.startedAt,
            config: session.config
        };
    }

    function isValidDraft(draft) {
        if (!draft || typeof draft !== "object" || draft.version !== 1 ||
            !["practice", "review", "exam"].includes(draft.mode) ||
            !Array.isArray(draft.ids) || draft.ids.length === 0 ||
            !Number.isInteger(draft.index) || draft.index < 0 || draft.index >= draft.ids.length ||
            !draft.choices || typeof draft.choices !== "object" ||
            !draft.choiceOrder || typeof draft.choiceOrder !== "object" ||
            !Array.isArray(draft.submitted) || !Number.isFinite(draft.startedAt) ||
            !draft.config || typeof draft.config !== "object" ||
            !["practice", "review", "exam"].includes(draft.config.mode) ||
            draft.config.mode !== draft.mode ||
            !(draft.config.topic === "all" || topicById.has(draft.config.topic)) ||
            !(draft.config.count === "all" || (Number.isInteger(Number(draft.config.count)) && Number(draft.config.count) > 0)) ||
            !["15", "30", "45", "60"].includes(String(draft.config.minutes)) ||
            typeof draft.config.shuffleQuestions !== "boolean" ||
            typeof draft.config.shuffleOptions !== "boolean") return false;

        const ids = new Set(draft.ids);
        if (ids.size !== draft.ids.length || draft.ids.some((id) => !questionById.has(id))) return false;
        if (draft.mode === "exam" && !Number.isFinite(draft.endsAt)) return false;
        return draft.ids.every((id) => {
            const question = questionById.get(id);
            const order = draft.choiceOrder[id];
            return Array.isArray(order) &&
                order.length === question.options.length &&
                new Set(order).size === question.options.length &&
                order.every((optionId) => question.options.some((option) => option.id === optionId));
        }) && draft.submitted.every((id) => ids.has(id)) &&
            draft.submitted.every((id) => Object.hasOwn(draft.choices, id)) &&
            Object.entries(draft.choices).every(([id, choice]) =>
                ids.has(Number(id)) && questionById.get(Number(id)).options.some((option) => option.id === choice));
    }

    function loadDraft() {
        try {
            const raw = localStorage.getItem(draftStorageKey);
            if (!raw) return null;
            const draft = JSON.parse(raw);
            if (!isValidDraft(draft)) {
                elements.status.textContent = "Không thể khôi phục lượt làm dở vì dữ liệu không hợp lệ.";
                return null;
            }
            return draft;
        } catch (error) {
            elements.status.textContent = "Không thể đọc lượt làm dở từ bộ nhớ trình duyệt.";
            return null;
        }
    }

    function saveDraft() {
        if (!session) return;
        unfinishedDraft = serializeSession();
        updateResumeButton();
        try {
            localStorage.setItem(draftStorageKey, JSON.stringify(unfinishedDraft));
        } catch (error) {
            elements.status.textContent = "Không thể lưu lượt làm dở; tiến độ đã trả lời vẫn được lưu riêng.";
        }
    }

    function clearDraft() {
        unfinishedDraft = null;
        try {
            localStorage.removeItem(draftStorageKey);
        } catch (error) {
            elements.status.textContent = "Không thể xóa lượt làm dở khỏi bộ nhớ trình duyệt.";
        }
        updateResumeButton();
    }

    function loadTheme() {
        try {
            const savedTheme = localStorage.getItem(themeKey);
            if (savedTheme === "light" || savedTheme === "dark") return savedTheme;
        } catch (error) {
            elements.status.textContent = "Không thể lưu lựa chọn giao diện; giao diện mặc định vẫn hoạt động.";
        }
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }

    function setTheme(theme) {
        elements.root.dataset.theme = theme;
        const isDark = theme === "dark";
        elements.themeColor.content = isDark ? "#17251f" : "#f3efdf";
        elements.themeButton.setAttribute("aria-pressed", String(isDark));
        elements.themeButton.setAttribute("aria-label", isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối");
        elements.themeIcon.textContent = isDark ? "☀" : "◐";
        elements.themeLabel.textContent = isDark ? "Giao diện sáng" : "Giao diện tối";
        try {
            localStorage.setItem(themeKey, theme);
        } catch (error) {
            elements.status.textContent = "Không thể lưu lựa chọn giao diện; lựa chọn này chỉ có hiệu lực trong phiên hiện tại.";
        }
    }

    function askConfirmation(title, message, acceptLabel) {
        elements.confirmationTitle.textContent = title;
        elements.confirmationMessage.textContent = message;
        elements.confirmationAccept.textContent = acceptLabel;
        return new Promise((resolve) => {
            confirmationResolver = resolve;
            elements.confirmation.showModal();
            elements.confirmationCancel.focus();
        });
    }

    function settleConfirmation(accepted) {
        if (!elements.confirmation.open) return;
        const resolve = confirmationResolver;
        confirmationResolver = null;
        elements.confirmation.close();
        if (resolve) resolve(accepted);
    }

    function setFontSize(step, persist = true) {
        fontSizeStep = Math.max(0, Math.min(questionFontSizes.length - 1, step));
        elements.root.style.setProperty("--question-font-size", `${questionFontSizes[fontSizeStep]}rem`);
        elements.fontSmaller.disabled = fontSizeStep === 0;
        elements.fontLarger.disabled = fontSizeStep === questionFontSizes.length - 1;
        if (persist) {
            try {
                localStorage.setItem(fontSizeStorageKey, String(fontSizeStep));
            } catch (error) {
                elements.status.textContent = "Không thể lưu cỡ chữ; lựa chọn hiện tại vẫn được áp dụng.";
            }
        }
    }

    function loadPreferences() {
        try {
            const rawSize = localStorage.getItem(fontSizeStorageKey);
            const savedSize = rawSize === null ? null : Number(rawSize);
            if (Number.isInteger(savedSize) && savedSize >= 0 && savedSize < questionFontSizes.length) {
                fontSizeStep = savedSize;
            }
            elements.autoAdvance.checked = localStorage.getItem(autoAdvanceStorageKey) === "true";
            const rawVolume = localStorage.getItem("trac-nghiem-chinh-tri-music-volume-v1");
            const savedVolume = rawVolume === null ? null : Number(rawVolume);
            if (savedVolume !== null && Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1) {
                elements.musicVolume.value = String(savedVolume);
                elements.audio.volume = savedVolume;
            }
        } catch (error) {
            elements.status.textContent = "Không thể đọc tùy chọn đã lưu; các thiết lập mặc định vẫn hoạt động.";
        }
        setFontSize(fontSizeStep, false);
    }

    function updateMusicControls() {
        const activeTrack = elements.audio.paused ? pendingMusicTrack : elements.audio.dataset.track;
        elements.musicButtons.forEach((button) => {
            const track = button.dataset.musicTrack;
            const isActive = track === activeTrack;
            button.setAttribute("aria-pressed", String(isActive));
            button.setAttribute("aria-label", `${isActive ? "Tắt" : "Bật"} nhạc ${musicTracks[track].label}`);
            button.querySelector("[data-music-icon]").textContent = isActive ? "Ⅱ" : "♫";
        });
    }

    async function toggleMusic(track) {
        const selectedTrack = musicTracks[track];
        if (!selectedTrack) {
            elements.musicStatus.textContent = "Không tìm thấy tệp nhạc cho lựa chọn này.";
            return;
        }

        const isActive = pendingMusicTrack === track ||
            (!elements.audio.paused && elements.audio.dataset.track === track);
        if (isActive) {
            musicRequestId += 1;
            pendingMusicTrack = null;
            elements.audio.pause();
            updateMusicControls();
            elements.musicStatus.textContent = `Đã tắt nhạc ${selectedTrack.label}.`;
            return;
        }

        const requestId = ++musicRequestId;
        pendingMusicTrack = track;
        if (elements.audio.dataset.track !== track) {
            const source = window.location.protocol === "file:" && selectedTrack.dataSource
                ? selectedTrack.dataSource
                : selectedTrack.source;
            elements.audio.pause();
            elements.audio.src = source;
            elements.audio.dataset.track = track;
            elements.audio.load();
        }
        updateMusicControls();

        try {
            await elements.audio.play();
            if (requestId !== musicRequestId) {
                if (pendingMusicTrack === null && elements.audio.dataset.track === track) {
                    elements.audio.pause();
                }
                return;
            }
            pendingMusicTrack = null;
            elements.musicStatus.textContent = `Đang phát nhạc ${selectedTrack.label}.`;
            updateMusicControls();
        } catch {
            if (requestId !== musicRequestId) return;
            pendingMusicTrack = null;
            updateMusicControls();
            elements.musicStatus.textContent = "Không phát được bản nhạc. Hãy thử chọn lại hoặc kiểm tra tệp âm thanh.";
        }
    }

    function renderTopicProgress(container, entries) {
        container.replaceChildren();
        entries.forEach((entry) => {
            const item = document.createElement("div");
            item.className = "topic-progress-item";
            const heading = document.createElement("div");
            heading.className = "topic-progress-heading";
            const name = document.createElement("strong");
            name.textContent = entry.topic.label;
            const summary = document.createElement("span");
            summary.textContent = entry.completed
                ? `${entry.completed}/${entry.total} câu · ${entry.accuracy}% đúng (${entry.correct}/${entry.completed})`
                : `0/${entry.total} câu · Chưa có đáp án`;
            const rating = document.createElement("span");
            rating.className = "topic-rating";
            rating.textContent = entry.completed < 3
                ? "Đang học"
                : entry.accuracy >= 80
                    ? "Điểm mạnh"
                    : entry.accuracy < 60
                        ? "Cần ôn"
                        : "Ổn định";
            heading.append(name, summary, rating);

            const track = document.createElement("div");
            track.className = "topic-progress-track";
            track.setAttribute("role", "progressbar");
            track.setAttribute("aria-label", `${entry.topic.label}: ${summary.textContent}`);
            track.setAttribute("aria-valuemin", "0");
            track.setAttribute("aria-valuemax", String(entry.total));
            track.setAttribute("aria-valuenow", String(entry.completed));
            const fill = document.createElement("span");
            fill.style.width = `${entry.total ? (entry.completed / entry.total) * 100 : 0}%`;
            track.append(fill);
            item.append(heading, track);
            container.append(item);
        });
    }

    function updateOverview() {
        const answeredIds = Object.keys(progress.answered).map(Number).filter((id) => questionById.has(id));
        const correctCount = answeredIds.filter((id) => progress.answered[id] && progress.answered[id].correct).length;
        const wrongCount = answeredIds.filter((id) => progress.answered[id] && !progress.answered[id].correct).length;
        const bookmarkCount = progress.bookmarks.filter((id) => questionById.has(id)).length;
        const ratio = answeredIds.length ? Math.round((correctCount / answeredIds.length) * 100) : 0;

        elements.heroTotal.textContent = String(questions.length);
        elements.progressTotal.textContent = String(questions.length);
        elements.progressTitleTotal.textContent = String(questions.length);
        elements.footerTotal.textContent = String(questions.length);
        elements.answeredCount.textContent = String(answeredIds.length);
        elements.overallProgress.style.width = `${Math.min(100, (answeredIds.length / questions.length) * 100)}%`;
        elements.overallProgressTrack.setAttribute("aria-valuemax", String(questions.length));
        elements.overallProgressTrack.setAttribute("aria-valuenow", String(answeredIds.length));
        elements.accuracy.textContent = answeredIds.length
            ? `Đúng ${correctCount} câu · Cần ôn lại ${wrongCount} câu · Tỉ lệ đúng ${ratio}%`
            : "Chưa có kết quả — hãy bắt đầu với vài câu.";
        elements.wrongCount.textContent = String(wrongCount);
        elements.bookmarkCount.textContent = String(bookmarkCount);
        elements.wrongStart.disabled = wrongCount === 0;
        elements.wrongStart.title = wrongCount ? `Ôn lại ${wrongCount} câu sai` : "Chưa có câu trả lời sai";
        elements.bookmarksStart.disabled = bookmarkCount === 0;
        elements.bookmarksStart.title = bookmarkCount
            ? `Ôn lại ${bookmarkCount} câu đã đánh dấu`
            : "Chưa có câu được đánh dấu";
        renderTopicProgress(elements.topicProgress, topics.map((topic) => {
            const topicQuestions = questions.filter((question) => question.topic === topic.id);
            const answers = topicQuestions.map((question) => progress.answered[question.id]).filter(Boolean);
            const correct = answers.filter((answer) => answer.correct).length;
            return {
                topic,
                completed: answers.length,
                total: topicQuestions.length,
                correct,
                accuracy: answers.length ? Math.round((correct / answers.length) * 100) : 0
            };
        }));
        updateResumeButton();

        const lastAttempt = progress.attempts[0];
        const lastMode = lastAttempt && lastAttempt.mode === "exam"
            ? "Thi thử"
            : lastAttempt && lastAttempt.mode === "review"
                ? "Ôn lại"
                : "Luyện tập";
        elements.lastResult.textContent = lastAttempt
            ? `${lastAttempt.score}/${lastAttempt.total} câu · ${lastMode}`
            : "Chưa có lượt làm bài";
    }

    function shuffle(items) {
        const copy = [...items];
        for (let i = copy.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    function currentPool() {
        const selectedTopic = elements.topic.value;
        return questions.filter((question) => selectedTopic === "all" || topicFor(question.id).id === selectedTopic);
    }

    async function startSession(mode) {
        let pool = currentPool();
        if (mode === "wrong") {
            pool = pool.filter((question) => progress.answered[question.id] && !progress.answered[question.id].correct);
        } else if (mode === "bookmarks") {
            const bookmarked = new Set(progress.bookmarks);
            pool = pool.filter((question) => bookmarked.has(question.id));
        }

        if (!pool.length) {
            elements.status.textContent = mode === "wrong"
                ? "Chưa có câu sai trong chủ đề này để ôn."
                : mode === "bookmarks"
                    ? "Bạn chưa đánh dấu câu nào trong chủ đề này."
                    : "Chủ đề này hiện không có câu hỏi.";
            return;
        }

        if (unfinishedDraft) {
            const discard = await askConfirmation(
                "Thay lượt làm dở?",
                "Bắt đầu lượt mới sẽ xóa lượt chưa nộp đang lưu. Bạn có muốn tiếp tục không?",
                "Bắt đầu lượt mới"
            );
            if (!discard) return;
            clearDraft();
        }

        if (elements.shuffleQuestions.checked) pool = shuffle(pool);
        const requestedCount = elements.count.value === "all" ? pool.length : Number(elements.count.value);
        const selected = pool.slice(0, requestedCount);
        const sessionMode = mode === "exam" ? "exam" : (mode === "wrong" || mode === "bookmarks" ? "review" : "practice");
        const choiceOrder = {};

        selected.forEach((question) => {
            const options = elements.shuffleOptions.checked ? shuffle(question.options) : [...question.options];
            choiceOrder[question.id] = options.map((option) => option.id);
        });

        const startedAt = Date.now();
        session = {
            mode: sessionMode,
            ids: selected.map((question) => question.id),
            index: 0,
            choices: {},
            submitted: new Set(),
            choiceOrder,
            endsAt: sessionMode === "exam" ? startedAt + Number(elements.minutes.value) * 60 * 1000 : null,
            startedAt,
            config: {
                mode: sessionMode,
                topic: elements.topic.value,
                count: elements.count.value,
                minutes: elements.minutes.value,
                shuffleQuestions: elements.shuffleQuestions.checked,
                shuffleOptions: elements.shuffleOptions.checked
            }
        };
        elements.status.textContent = "";
        saveDraft();
        showView("quiz");
        renderQuestion();
        if (sessionMode === "exam") startTimer();
        else stopTimer();
    }

    function showView(name) {
        elements.root.dataset.view = name;
        elements.home.hidden = name !== "home";
        elements.gallery.hidden = name !== "home";
        elements.quiz.hidden = name !== "quiz";
        elements.results.hidden = name !== "results";
        if (name === "home") updateOverview();
        const focusTargets = {
            home: document.querySelector("#page-title"),
            quiz: elements.prompt,
            results: document.querySelector("#results-title")
        };
        focusTargets[name].focus();
        if (name === "home") {
            window.scrollTo({ top: 0, behavior: "auto" });
        } else {
            const view = name === "quiz" ? elements.quiz : elements.results;
            const top = view.getBoundingClientRect().top + window.scrollY - 16;
            window.scrollTo({ top, behavior: "auto" });
        }
    }

    function resumeDraft() {
        if (!unfinishedDraft || !isValidDraft(unfinishedDraft)) {
            elements.status.textContent = "Không tìm thấy lượt làm dở hợp lệ để tiếp tục.";
            return;
        }
        session = {
            ...unfinishedDraft,
            submitted: new Set(unfinishedDraft.submitted)
        };
        const config = session.config;
        if (config) {
            elements.topic.value = config.topic;
            elements.count.value = config.count;
            elements.minutes.value = config.minutes;
            elements.shuffleQuestions.checked = config.shuffleQuestions;
            elements.shuffleOptions.checked = config.shuffleOptions;
        }
        elements.status.textContent = "";
        if (session.mode === "exam" && session.endsAt <= Date.now()) {
            finishSession(true);
            return;
        }
        showView("quiz");
        renderQuestion();
        if (session.mode === "exam") startTimer();
        else stopTimer();
    }

    function renderQuestionNavigation() {
        elements.questionNav.replaceChildren();
        elements.questionNav.setAttribute("aria-label", `Điều hướng ${session.ids.length} câu hỏi`);
        session.ids.forEach((id, index) => {
            const question = questionById.get(id);
            const selectedId = session.choices[id];
            const submitted = session.submitted.has(id);
            const bookmarked = progress.bookmarks.includes(id);
            const isCurrent = index === session.index;
            const state = session.mode !== "exam" && submitted
                ? (selectedId === question.answer ? "correct" : "incorrect")
                : selectedId ? "answered" : "unanswered";
            const labels = {
                correct: "đã trả lời đúng",
                incorrect: "đã trả lời sai",
                answered: "đã trả lời",
                unanswered: "chưa trả lời"
            };
            const button = document.createElement("button");
            button.type = "button";
            button.className = `question-nav-button is-${state}`;
            if (isCurrent) button.classList.add("is-current");
            if (bookmarked) button.classList.add("is-bookmarked");
            button.setAttribute("aria-label", `Câu ${index + 1}, ${labels[state]}${isCurrent ? ", câu hiện tại" : ""}${bookmarked ? ", đã đánh dấu" : ""}`);
            if (isCurrent) button.setAttribute("aria-current", "step");
            button.dataset.questionIndex = String(index);

            const number = document.createElement("span");
            number.textContent = String(index + 1);
            number.className = "question-nav-number";
            const status = document.createElement("span");
            status.className = "question-nav-status";
            status.setAttribute("aria-hidden", "true");
            status.textContent = state === "correct" ? "✓" : state === "incorrect" ? "✕" : state === "answered" ? "•" : "○";
            const mark = document.createElement("span");
            mark.className = "question-nav-bookmark";
            mark.setAttribute("aria-hidden", "true");
            mark.textContent = bookmarked ? "★" : "";
            button.append(number, status, mark);
            button.addEventListener("click", () => {
                session.index = index;
                saveDraft();
                renderQuestion();
                elements.prompt.focus({ preventScroll: true });
            });
            elements.questionNav.append(button);
        });
    }

    function renderQuestion() {
        if (autoAdvanceTimer !== null) {
            window.clearTimeout(autoAdvanceTimer);
            autoAdvanceTimer = null;
        }
        const id = session.ids[session.index];
        const question = questionById.get(id);
        const topic = topicFor(id);
        const isExam = session.mode === "exam";
        const hasSubmitted = session.submitted.has(id);
        const selectedId = session.choices[id];
        const correctOption = question.options.find((option) => option.id === question.answer);

        elements.sessionMode.textContent = isExam ? "Thi thử" : session.mode === "review" ? "Ôn tập" : "Luyện tập";
        elements.timer.hidden = !isExam;
        elements.counter.textContent = `Câu ${session.index + 1} / ${session.ids.length}`;
        elements.sessionProgress.style.width = `${((session.index + 1) / session.ids.length) * 100}%`;
        elements.sessionProgressTrack.setAttribute("aria-valuemax", String(session.ids.length));
        elements.sessionProgressTrack.setAttribute("aria-valuenow", String(session.index + 1));
        elements.topicLabel.textContent = topic.label;
        elements.number.textContent = String(id).padStart(2, "0");
        elements.prompt.textContent = question.prompt;
        elements.options.replaceChildren();
        renderQuestionNavigation();

        session.choiceOrder[id].forEach((optionId, position) => {
            const option = question.options.find((item) => item.id === optionId);
            const button = document.createElement("button");
            button.type = "button";
            button.className = "answer-option";
            button.dataset.choice = option.id;
            button.setAttribute("aria-pressed", String(selectedId === option.id));
            button.disabled = !isExam && hasSubmitted;
            if (selectedId === option.id) button.classList.add("is-selected");
            if (!isExam && hasSubmitted && option.id === question.answer) button.classList.add("is-correct");
            if (!isExam && hasSubmitted && selectedId === option.id && option.id !== question.answer) button.classList.add("is-incorrect");

            const letter = document.createElement("span");
            letter.className = "answer-letter";
            letter.textContent = "ABCD"[position];
            const text = document.createElement("span");
            text.textContent = option.text;
            const mark = document.createElement("span");
            mark.className = "answer-option-mark";
            mark.setAttribute("aria-hidden", "true");
            if (!isExam && hasSubmitted && option.id === question.answer) mark.textContent = "✓";
            else if (!isExam && hasSubmitted && selectedId === option.id) mark.textContent = "✕";
            button.append(letter, text, mark);
            elements.options.append(button);
        });

        elements.feedback.hidden = isExam || !hasSubmitted;
        elements.feedback.className = "answer-feedback";
        elements.feedback.replaceChildren();
        if (!isExam && hasSubmitted) {
            const correct = selectedId === question.answer;
            const correctPosition = session.choiceOrder[id].indexOf(question.answer);
            const correctLabel = "ABCD"[correctPosition];
            const encouragement = document.createElement("p");
            encouragement.className = "feedback-encouragement";
            encouragement.textContent = correct
                ? "Bé yêu làm tốt lắm, cứ tiếp tục phát huy nhé"
                : "Không sao đâu em yêu, luôn có anh ở đây";
            const answer = document.createElement("p");
            answer.className = "feedback-answer";
            answer.textContent = correct
                ? `Đáp án ${correctLabel} là phương án đúng.`
                : `Đáp án đúng là ${correctLabel}: ${correctOption.text}`;
            elements.feedback.append(encouragement, answer);
            const explanationValue = question.explanation || question.note || question.notes;
            const explanation = typeof explanationValue === "string"
                ? explanationValue.trim()
                : Array.isArray(explanationValue)
                    ? explanationValue.filter((note) => typeof note === "string" && note.trim()).join("\n")
                    : "";
            if (explanation) {
                const note = document.createElement("p");
                note.className = "feedback-explanation";
                note.textContent = `Giải thích: ${explanation}`;
                elements.feedback.append(note);
            }
            elements.feedback.classList.add(correct ? "is-correct" : "is-incorrect");
        }

        const isBookmarked = progress.bookmarks.includes(id);
        elements.bookmarkButton.setAttribute("aria-pressed", String(isBookmarked));
        elements.bookmarkButton.setAttribute("aria-label", isBookmarked ? "Bỏ đánh dấu câu hỏi" : "Đánh dấu câu hỏi để ôn lại");
        elements.bookmarkButton.querySelector("span:first-child").textContent = isBookmarked ? "★" : "☆";
        elements.bookmarkLabel.textContent = isBookmarked ? "Đã đánh dấu" : "Đánh dấu";
        elements.previous.disabled = session.index === 0;
        elements.next.hidden = false;
        elements.finishExam.hidden = !isExam;
        const isLastQuestion = session.index === session.ids.length - 1;
        elements.next.disabled = isExam && isLastQuestion;
        elements.next.textContent = isLastQuestion && !isExam ? "Xem kết quả →" : "Câu tiếp theo →";
    }

    function recordAnswer(question, choiceId) {
        const correct = choiceId === question.answer;
        progress.answered[question.id] = {
            choice: choiceId,
            correct,
            updatedAt: new Date().toISOString()
        };
        saveProgress();
    }

    function selectAnswer(optionId) {
        if (!session) return;
        const id = session.ids[session.index];
        const question = questionById.get(id);
        if (session.mode !== "exam" && session.submitted.has(id)) return;
        session.choices[id] = optionId;
        if (session.mode !== "exam") {
            session.submitted.add(id);
            recordAnswer(question, optionId);
            updateOverview();
        }
        saveDraft();
        renderQuestion();
        const selectedButton = elements.options.querySelector(`[data-choice="${optionId}"]`);
        if (session.mode === "exam" && selectedButton) selectedButton.focus({ preventScroll: true });
        else elements.feedback.focus({ preventScroll: true });
        if (session.mode !== "exam" && elements.autoAdvance.checked) {
            autoAdvanceTimer = window.setTimeout(() => {
                if (session && session.ids[session.index] === id && session.submitted.has(id)) {
                    advanceQuestion();
                }
            }, 1400);
        }
    }

    function toggleBookmark() {
        const id = session.ids[session.index];
        const set = new Set(progress.bookmarks);
        if (set.has(id)) set.delete(id);
        else set.add(id);
        progress.bookmarks = [...set].sort((a, b) => a - b);
        saveProgress();
        updateOverview();
        saveDraft();
        renderQuestion();
        elements.bookmarkButton.focus({ preventScroll: true });
    }

    function advanceQuestion() {
        if (!session) return;
        if (session.index === session.ids.length - 1) {
            finishSession();
            return;
        }
        session.index += 1;
        saveDraft();
        renderQuestion();
        elements.prompt.focus({ preventScroll: true });
    }

    function moveQuestion(offset) {
        if (!session) return;
        const nextIndex = Math.max(0, Math.min(session.ids.length - 1, session.index + offset));
        if (nextIndex === session.index) return;
        session.index = nextIndex;
        saveDraft();
        renderQuestion();
        elements.prompt.focus({ preventScroll: true });
    }

    function startTimer() {
        stopTimer();
        const update = () => {
            const remaining = Math.max(0, session.endsAt - Date.now());
            const seconds = Math.ceil(remaining / 1000);
            const minutesText = String(Math.floor(seconds / 60)).padStart(2, "0");
            const secondsText = String(seconds % 60).padStart(2, "0");
            elements.timer.textContent = `${minutesText}:${secondsText}`;
            elements.timer.classList.toggle("is-urgent", seconds <= 60);
            if (seconds === 0) finishSession(true);
        };
        update();
        timerId = window.setInterval(update, 1000);
    }

    function stopTimer() {
        if (timerId !== null) window.clearInterval(timerId);
        timerId = null;
    }

    function formatDuration(seconds) {
        const total = Math.max(0, Math.floor(seconds));
        const hours = Math.floor(total / 3600);
        const minutes = Math.floor((total % 3600) / 60);
        const remainder = total % 60;
        return hours
            ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
            : `${minutes}:${String(remainder).padStart(2, "0")}`;
    }

    function getQuestionExplanation(question) {
        const value = question.explanation || question.note || question.notes;
        if (typeof value === "string") return value.trim();
        if (Array.isArray(value)) {
            return value.filter((note) => typeof note === "string" && note.trim()).join("\n");
        }
        return "";
    }

    function renderReviewList(filter = elements.reviewFilter.value) {
        elements.reviewList.replaceChildren();
        const rows = latestResultRows.filter((row) => {
            const bookmarked = progress.bookmarks.includes(row.id);
            if (filter === "wrong") return Boolean(row.choice) && !row.correct;
            if (filter === "correct") return row.correct;
            if (filter === "unanswered") return !row.choice;
            if (filter === "bookmarked") return bookmarked;
            return true;
        });
        if (!rows.length) {
            const empty = document.createElement("p");
            empty.className = "muted-copy";
            empty.textContent = "Không có câu hỏi phù hợp với bộ lọc này.";
            elements.reviewList.append(empty);
            return;
        }

        rows.forEach((row) => {
            const bookmarked = progress.bookmarks.includes(row.id);
            const state = !row.choice ? "unanswered" : row.correct ? "correct" : "incorrect";
            const labels = { correct: "✓ Đúng", incorrect: "✕ Cần ôn", unanswered: "○ Chưa trả lời" };
            const item = document.createElement("article");
            item.className = `review-item is-${state}${bookmarked ? " is-bookmarked" : ""}`;
            const heading = document.createElement("div");
            heading.className = "review-item-heading";
            const title = document.createElement("strong");
            title.textContent = `Câu ${row.id} · ${topicFor(row.id).label}`;
            const badge = document.createElement("span");
            badge.className = "review-state";
            badge.textContent = `${labels[state]}${bookmarked ? " · ★" : ""}`;
            heading.append(title, badge);
            const prompt = document.createElement("p");
            prompt.className = "review-prompt";
            prompt.textContent = row.question.prompt;
            const chosen = document.createElement("p");
            chosen.textContent = row.selectedOption
                ? `Bạn chọn ${row.selectedLabel}: ${row.selectedOption.text}`
                : "Bạn chưa chọn đáp án.";
            item.append(heading, prompt, chosen);
            if (!row.correct) {
                const answer = document.createElement("p");
                answer.className = "correct-answer";
                answer.textContent = `Đáp án đúng: ${row.correctLabel}: ${row.correctOption.text}`;
                item.append(answer);
            }
            const explanation = getQuestionExplanation(row.question);
            if (explanation) {
                const note = document.createElement("p");
                note.className = "review-explanation";
                note.textContent = `Giải thích: ${explanation}`;
                item.append(note);
            }
            elements.reviewList.append(item);
        });
    }

    function finishSession(timeExpired = false) {
        if (!session) return;
        stopTimer();
        if (autoAdvanceTimer !== null) {
            window.clearTimeout(autoAdvanceTimer);
            autoAdvanceTimer = null;
        }
        const rows = session.ids.map((id) => {
            const question = questionById.get(id);
            const choice = session.choices[id] || null;
            const correctOption = question.options.find((option) => option.id === question.answer);
            const selectedOption = question.options.find((option) => option.id === choice);
            const order = session.choiceOrder[id];
            const labelFor = (optionId) => optionId ? "ABCD"[order.indexOf(optionId)] : null;
            return {
                id,
                question,
                choice,
                selectedOption,
                correctOption,
                selectedLabel: labelFor(choice),
                correctLabel: labelFor(question.answer),
                correct: choice === question.answer
            };
        });
        const score = rows.filter((row) => row.correct).length;
        const elapsedSeconds = Math.floor((Date.now() - session.startedAt) / 1000);

        if (session.mode === "exam") {
            rows.forEach((row) => {
                if (row.choice) recordAnswer(row.question, row.choice);
            });
        }

        const attempt = {
            mode: session.mode,
            score,
            total: rows.length,
            date: new Date().toISOString(),
            durationSeconds: elapsedSeconds,
            config: session.config
        };
        progress.attempts.unshift(attempt);
        progress.attempts = progress.attempts.slice(0, 20);
        saveProgress();
        lastSessionConfig = session.config;

        elements.score.textContent = `${score} / ${rows.length}`;
        elements.scorePercent.textContent = `${Math.round((score / rows.length) * 100)}%`;
        elements.resultDuration.textContent = `Thời gian hoàn thành: ${formatDuration(elapsedSeconds)}`;
        const incorrectCount = rows.filter((row) => row.choice && !row.correct).length;
        const unansweredCount = rows.filter((row) => !row.choice).length;
        elements.scoreCaption.textContent =
            `${timeExpired ? "Hết giờ, bài đã được nộp tự động. " : ""}` +
            `Đúng ${score} trên ${rows.length} câu đã chọn · ` +
            `Sai ${incorrectCount} · Chưa trả lời ${unansweredCount}.`;

        latestResultRows = rows;
        elements.reviewFilter.value = "all";
        renderReviewList("all");
        renderTopicProgress(elements.topicStats, topics.map((topic) => {
            const topicRows = rows.filter((row) => row.question.topic === topic.id);
            const answered = topicRows.filter((row) => row.choice);
            const correct = answered.filter((row) => row.correct).length;
            return {
                topic,
                completed: answered.length,
                total: topicRows.length,
                correct,
                accuracy: answered.length ? Math.round((correct / answered.length) * 100) : 0
            };
        }));

        const missed = rows.filter((row) => row.choice && !row.correct);
        elements.reviewMissed.disabled = missed.length === 0;
        elements.reviewMissed.dataset.questionIds = missed.map((row) => row.id).join(",");
        elements.newSameConfig.disabled = !lastSessionConfig ||
            !["practice", "exam"].includes(lastSessionConfig.mode);
        clearDraft();
        session = null;
        showView("results");
    }

    function startMissedReview() {
        const ids = (elements.reviewMissed.dataset.questionIds || "").split(",").filter(Boolean).map(Number);
        if (!ids.length) return;
        const savedTopic = elements.topic.value;
        elements.topic.value = "all";
        const selected = ids.map((id) => questionById.get(id)).filter(Boolean);
        const choiceOrder = {};
        selected.forEach((question) => {
            const options = elements.shuffleOptions.checked ? shuffle(question.options) : [...question.options];
            choiceOrder[question.id] = options.map((option) => option.id);
        });
        session = {
            mode: "review",
            ids: selected.map((question) => question.id),
            index: 0,
            choices: {},
            submitted: new Set(),
            choiceOrder,
            endsAt: null,
            startedAt: Date.now(),
            config: {
                mode: "review",
                topic: elements.topic.value,
                count: String(selected.length),
                minutes: elements.minutes.value,
                shuffleQuestions: false,
                shuffleOptions: elements.shuffleOptions.checked
            }
        };
        elements.topic.value = savedTopic;
        saveDraft();
        showView("quiz");
        renderQuestion();
    }

    function applySessionConfig(config) {
        elements.topic.value = config.topic;
        elements.count.value = config.count;
        elements.minutes.value = config.minutes;
        elements.shuffleQuestions.checked = config.shuffleQuestions;
        elements.shuffleOptions.checked = config.shuffleOptions;
    }

    function startSameConfig() {
        if (!lastSessionConfig || !["practice", "exam"].includes(lastSessionConfig.mode)) return;
        applySessionConfig(lastSessionConfig);
        void startSession(lastSessionConfig.mode);
    }

    function exportProgress() {
        try {
            const backup = {
                app: "trac-nghiem-chinh-tri",
                version: 1,
                exportedAt: new Date().toISOString(),
                progress,
                draft: unfinishedDraft
            };
            const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = `trac-nghiem-chinh-tri-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
            elements.status.textContent = "Đã tạo tệp sao lưu tiến độ và lượt làm dở.";
        } catch (error) {
            elements.status.textContent = "Không thể tạo tệp sao lưu trên trình duyệt này.";
        }
    }

    function isValidProgressBackup(saved) {
        if (!saved || typeof saved !== "object" || !Array.isArray(saved.bookmarks) ||
            !saved.answered || typeof saved.answered !== "object" || Array.isArray(saved.answered) ||
            !Array.isArray(saved.attempts)) return false;
        if (saved.bookmarks.some((id) => !questionById.has(id))) return false;
        if (Object.entries(saved.answered).some(([id, answer]) => {
            const question = questionById.get(Number(id));
            return !question || !answer || typeof answer !== "object" ||
                typeof answer.correct !== "boolean" ||
                !question.options.some((option) => option.id === answer.choice);
        })) return false;
        return saved.attempts.every((attempt) => attempt && typeof attempt === "object" &&
            Number.isFinite(attempt.score) && Number.isFinite(attempt.total));
    }

    async function importProgress(file) {
        try {
            const payload = JSON.parse(await file.text());
            const isBackup = payload && payload.app === "trac-nghiem-chinh-tri";
            const importedProgress = isBackup ? payload.progress : payload;
            const importedDraft = isBackup ? (payload.draft ?? null) : null;
            if (!isValidProgressBackup(importedProgress) ||
                (importedDraft !== null && !isValidDraft(importedDraft))) {
                elements.status.textContent = "Tệp JSON không có cấu trúc tiến độ hợp lệ.";
                return;
            }
            const accepted = await askConfirmation(
                "Khôi phục tiến độ?",
                "Tiến độ và lượt làm dở hiện tại sẽ được thay bằng dữ liệu trong tệp sao lưu.",
                "Khôi phục"
            );
            if (!accepted) return;

            const previousProgress = localStorage.getItem(storageKey);
            const previousDraft = localStorage.getItem(draftStorageKey);
            try {
                localStorage.setItem(storageKey, JSON.stringify(importedProgress));
                if (importedDraft) localStorage.setItem(draftStorageKey, JSON.stringify(importedDraft));
                else localStorage.removeItem(draftStorageKey);
            } catch (error) {
                try {
                    if (previousProgress === null) localStorage.removeItem(storageKey);
                    else localStorage.setItem(storageKey, previousProgress);
                    if (previousDraft === null) localStorage.removeItem(draftStorageKey);
                    else localStorage.setItem(draftStorageKey, previousDraft);
                } catch (rollbackError) {
                    canPersist = false;
                    elements.status.textContent = "Không thể hoàn tất hoặc khôi phục dữ liệu cũ. Hãy sao lưu tiến độ trước khi đóng trang.";
                    return;
                }
                throw error;
            }
            canPersist = true;
            progress = importedProgress;
            unfinishedDraft = importedDraft;
            lastSessionConfig = progress.attempts[0]?.config || null;
            updateOverview();
            elements.status.textContent = "Đã khôi phục tiến độ từ tệp JSON.";
        } catch (error) {
            elements.status.textContent = "Không thể đọc hoặc lưu tệp JSON. Hãy kiểm tra tệp và thử lại.";
        } finally {
            elements.importFile.value = "";
        }
    }

    async function resetProgress() {
        const accepted = await askConfirmation(
            "Làm lại toàn bộ tiến độ?",
            "Thao tác này sẽ xóa câu đã làm, câu đánh dấu, kết quả và lượt làm dở trên thiết bị này.",
            "Xóa tiến độ"
        );
        if (!accepted) return;
        try {
            const previousProgress = localStorage.getItem(storageKey);
            const previousDraft = localStorage.getItem(draftStorageKey);
            try {
                localStorage.removeItem(storageKey);
                localStorage.removeItem(draftStorageKey);
            } catch (error) {
                try {
                    if (previousProgress !== null) localStorage.setItem(storageKey, previousProgress);
                    if (previousDraft !== null) localStorage.setItem(draftStorageKey, previousDraft);
                } catch (rollbackError) {
                    canPersist = false;
                    elements.status.textContent = "Không thể xóa hoặc khôi phục tiến độ. Hãy sao lưu dữ liệu trước khi đóng trang.";
                    return;
                }
                elements.status.textContent = "Không thể xóa dữ liệu; tiến độ hiện có vẫn được giữ lại.";
                return;
            }
        } catch (error) {
            elements.status.textContent = "Không thể truy cập bộ nhớ trình duyệt để xóa tiến độ.";
            return;
        }
        progress = defaultProgress();
        unfinishedDraft = null;
        lastSessionConfig = null;
        updateOverview();
        elements.status.textContent = "Đã xóa tiến độ trên thiết bị này.";
    }

    function populateTopics() {
        topics.forEach((topic) => {
            const option = document.createElement("option");
            option.value = topic.id;
            option.textContent = topic.label;
            elements.topic.append(option);
        });
    }

    document.querySelectorAll("[data-start]").forEach((button) => {
        button.addEventListener("click", () => void startSession(button.dataset.start));
    });

    elements.setupForm.addEventListener("submit", (event) => {
        event.preventDefault();
        void startSession("practice");
    });
    elements.resumeDraft.addEventListener("click", resumeDraft);
    elements.options.addEventListener("click", (event) => {
        const button = event.target.closest("[data-choice]");
        if (button) selectAnswer(button.dataset.choice);
    });
    elements.previous.addEventListener("click", () => moveQuestion(-1));
    elements.next.addEventListener("click", advanceQuestion);
    elements.finishExam.addEventListener("click", async () => {
        if (!session) return;
        const unanswered = session.ids.filter((id) => !session.choices[id]).length;
        const message = unanswered
            ? `Còn ${unanswered} câu chưa trả lời. Nộp bài ngay bây giờ?`
            : "Bạn đã trả lời tất cả câu hỏi. Xác nhận nộp bài?";
        if (await askConfirmation("Nộp bài thi thử?", message, "Nộp bài")) finishSession();
    });
    elements.bookmarkButton.addEventListener("click", toggleBookmark);
    elements.reviewMissed.addEventListener("click", startMissedReview);
    elements.reviewFilter.addEventListener("change", () => renderReviewList());
    elements.newSameConfig.addEventListener("click", startSameConfig);
    elements.resetProgress.addEventListener("click", () => void resetProgress());
    elements.exportProgress.addEventListener("click", exportProgress);
    elements.importProgress.addEventListener("click", () => elements.importFile.click());
    elements.importFile.addEventListener("change", () => {
        const file = elements.importFile.files[0];
        if (file) void importProgress(file);
    });
    document.querySelector("#back-home").addEventListener("click", async () => {
        if (session && session.mode === "exam") {
            const leave = await askConfirmation(
                "Tạm dừng thi thử?",
                "Lượt thi sẽ được lưu lại để bạn có thể tiếp tục sau.",
                "Lưu và thoát"
            );
            if (!leave) return;
        }
        stopTimer();
        saveDraft();
        session = null;
        showView("home");
    });
    document.querySelector("#results-home").addEventListener("click", () => showView("home"));
    elements.themeButton.addEventListener("click", () => {
        setTheme(elements.root.dataset.theme === "dark" ? "light" : "dark");
    });
    elements.confirmationCancel.addEventListener("click", () => settleConfirmation(false));
    elements.confirmationAccept.addEventListener("click", () => settleConfirmation(true));
    elements.confirmation.addEventListener("close", () => {
        if (confirmationResolver) {
            const resolve = confirmationResolver;
            confirmationResolver = null;
            resolve(false);
        }
    });

    elements.fontSmaller.addEventListener("click", () => setFontSize(fontSizeStep - 1));
    elements.fontLarger.addEventListener("click", () => setFontSize(fontSizeStep + 1));
    elements.autoAdvance.addEventListener("change", () => {
        try {
            localStorage.setItem(autoAdvanceStorageKey, String(elements.autoAdvance.checked));
        } catch (error) {
            elements.status.textContent = "Không thể lưu tùy chọn tự chuyển câu.";
        }
    });
    elements.musicVolume.addEventListener("input", () => {
        const volume = Number(elements.musicVolume.value);
        elements.audio.volume = volume;
        try {
            localStorage.setItem("trac-nghiem-chinh-tri-music-volume-v1", String(volume));
        } catch (error) {
            elements.status.textContent = "Không thể lưu mức âm lượng trên thiết bị này.";
        }
    });
    elements.audio.volume = Number(elements.musicVolume.value);
    elements.audio.loop = true;
    elements.audio.addEventListener("play", updateMusicControls);
    elements.audio.addEventListener("pause", updateMusicControls);
    elements.audio.addEventListener("error", () => {
        musicRequestId += 1;
        pendingMusicTrack = null;
        updateMusicControls();
        elements.musicStatus.textContent = "Không thể tải bản nhạc đã chọn. Hãy kiểm tra tệp trong thư mục music.";
    });
    elements.musicButtons.forEach((button) => {
        button.addEventListener("click", () => void toggleMusic(button.dataset.musicTrack));
    });

    document.addEventListener("keydown", (event) => {
        if (!session || elements.confirmation.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
        const target = event.target instanceof Element ? event.target : null;
        if (!target || target.closest("input, textarea, select, [contenteditable='true']")) return;
        const key = event.key.toLowerCase();
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            moveQuestion(event.key === "ArrowLeft" ? -1 : 1);
            return;
        }
        if (key === "b") {
            event.preventDefault();
            toggleBookmark();
            return;
        }
        if (event.key === "Enter") {
            const focusedAnswer = target.closest("#answer-options [data-choice]");
            if (focusedAnswer && !session.choices[session.ids[session.index]]) return;
            if (focusedAnswer) {
                event.preventDefault();
                advanceQuestion();
                return;
            }
            if (target.closest("button, a")) return;
            event.preventDefault();
            advanceQuestion();
            return;
        }
        const position = /^[1-4]$/.test(event.key)
            ? Number(event.key) - 1
            : /^[a-d]$/i.test(event.key)
                ? key.charCodeAt(0) - 97
                : -1;
        if (position >= 0) {
            const questionId = session.ids[session.index];
            const optionId = session.choiceOrder[questionId][position];
            if (optionId) {
                event.preventDefault();
                selectAnswer(optionId);
            }
        }
    });

    populateTopics();
    progress = loadProgress();
    unfinishedDraft = loadDraft();
    lastSessionConfig = progress.attempts[0]?.config || null;
    loadPreferences();
    setTheme(loadTheme());
    updateOverview();
    updateMusicControls();
})();
