// --- CONFIGURATION ---
const CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vR7UDuPwhE3OUKIJeACBvoUpFCMJX_hVBPcxAUxmIh_LS6awxSCGGz1K0rdZOIQRXuGcVnPBWdVpJwn/pub?gid=421571041&single=true&output=csv";

// Optional: Replace with your Google Form URL later, or keep mailto for instant pre-filled tester reports
const FEEDBACK_EMAIL = "hello@ethnostem.my";
const FEEDBACK_FORM_URL = ""; // Paste Google Form URL here anytime if preferred

// --- STATE ---
let dictionaryDatabase = [];
let selectedCategories = new Set();
let isQuizMode = false;
let currentQuizWord = null;
let quizScore = 0;
let quizStreak = 0;
let currentAudio = null;

// --- DOM ELEMENTS ---
const searchBar = document.getElementById('searchBar');
const categoryContainer = document.getElementById('categoryContainer');
const resultsContainer = document.getElementById('resultsContainer');
const statusText = document.getElementById('statusText');
const toggleQuizBtn = document.getElementById('toggleQuizBtn');
const dictionarySection = document.getElementById('dictionarySection');
const quizSection = document.getElementById('quizSection');

// --- INITIALIZATION ---
Papa.parse(CSV_URL, {
    download: true,
    header: true,
    skipEmptyLines: true,
    complete: function(results) {
        dictionaryDatabase = results.data.filter(row => row.Root_Kadazan && row.Clean_English);
        statusText.textContent = `${dictionaryDatabase.length} words loaded.`;
        buildCategories();
        executeSearch();
    },
    error: function() {
        statusText.textContent = "Unable to load dictionary database. Please refresh.";
    }
});

// --- HELPERS ---
function escapeHtml(text) {
    if (!text) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function buildFeedbackLink(row) {
    if (FEEDBACK_FORM_URL) {
        return FEEDBACK_FORM_URL;
    }
    const subject = encodeURIComponent(`Boos Tokou Feedback: ${row.Root_Kadazan}`);
    const body = encodeURIComponent(
        `Kadazan Word: ${row.Root_Kadazan}\n` +
        `Variations: ${row.Variations_Kadazan || "-"}\n` +
        `Current English: ${row.Clean_English}\n` +
        `Current Malay: ${row.Malay_Translation || "-"}\n\n` +
        `Suggested Fix / Pronunciation Note:\n`
    );
    return `mailto:${FEEDBACK_EMAIL}?subject=${subject}&body=${body}`;
}

window.playWordAudio = function(word, audioUrl) {
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }

    if (audioUrl) {
        currentAudio = new Audio(audioUrl);
        currentAudio.play().catch(() => speakFallback(word));
    } else {
        speakFallback(word);
    }
};

function speakFallback(word) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'ms-MY'; // Close phonetic vowel/consonant mapping for Kadazan Papar
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
}

// --- FEATURE 1: MULTI-SELECT THEMATIC CATEGORIES ---
function buildCategories() {
    const rawCategories = dictionaryDatabase.map(row => (row.Category || "").trim()).filter(Boolean);
    const uniqueCategories = ['All', ...new Set(rawCategories)].sort();

    categoryContainer.innerHTML = uniqueCategories.map(cat =>
        `<button class="category-pill ${cat === 'All' ? 'active' : ''}" data-cat="${escapeHtml(cat)}" onclick="toggleCategory('${cat.replace(/'/g, "\\'")}')">${escapeHtml(cat)}</button>`
    ).join('');
}

window.toggleCategory = function(category) {
    if (category === 'All') {
        selectedCategories.clear();
    } else {
        if (selectedCategories.has(category)) {
            selectedCategories.delete(category);
        } else {
            selectedCategories.add(category);
        }
    }

    document.querySelectorAll('.category-pill').forEach(btn => {
        const catName = btn.getAttribute('data-cat');
        if (catName === 'All') {
            btn.classList.toggle('active', selectedCategories.size === 0);
        } else {
            btn.classList.toggle('active', selectedCategories.has(catName));
        }
    });

    executeSearch();
};

function executeSearch() {
    const query = searchBar.value.toLowerCase().trim();
    let filteredData = dictionaryDatabase;

    if (selectedCategories.size > 0) {
        filteredData = filteredData.filter(row => selectedCategories.has((row.Category || "").trim()));
    }

    if (query !== "") {
        filteredData = filteredData.filter(row => {
            return (row.Root_Kadazan || "").toLowerCase().includes(query) ||
                   (row.Variations_Kadazan || "").toLowerCase().includes(query) ||
                   (row.Clean_English || "").toLowerCase().includes(query) ||
                   (row.Malay_Translation || "").toLowerCase().includes(query);
        });
    }

    if (query === "" && selectedCategories.size === 0) {
        statusText.textContent = `${dictionaryDatabase.length} words loaded.`;
    } else {
        const shown = Math.min(filteredData.length, 100);
        statusText.textContent = `Showing ${shown} of ${filteredData.length} matching words (${dictionaryDatabase.length} total).`;
    }

    renderResults(filteredData);
}
searchBar.addEventListener('input', executeSearch);

// --- FEATURE 2 & 3: UI RENDERING, AUDIO & TESTER FEEDBACK ---
function renderResults(data) {
    resultsContainer.innerHTML = '';
    const displayData = data.slice(0, 100);

    if (displayData.length === 0) {
        resultsContainer.innerHTML = `<div class="status-text" style="text-align: center; padding: 24px 0;">No matching Kadazan-Papar words found.</div>`;
        return;
    }

    displayData.forEach(row => {
        const card = document.createElement('article');
        card.className = 'word-card';

        const hasRecordedAudio = Boolean(row.Audio_Link && row.Audio_Link.trim());
        const audioLabel = hasRecordedAudio ? "🔊 Native" : "🔊 Listen";
        const safeWordArg = (row.Root_Kadazan || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
        const safeUrlArg = (row.Audio_Link || "").trim().replace(/\\/g, "\\\\").replace(/'/g, "\\'");

        const audioHTML = `<button class="audio-btn" onclick="playWordAudio('${safeWordArg}', '${safeUrlArg}')" aria-label="Listen to ${escapeHtml(row.Root_Kadazan)}">${audioLabel}</button>`;

        const variationsHTML = row.Variations_Kadazan
            ? `<div class="kadazan-variations">(${escapeHtml(row.Variations_Kadazan)})</div>`
            : '';

        const contextHTML = row.English_Context
            ? `<span class="context-tag">[${escapeHtml(row.English_Context)}]</span>`
            : '';

        const sentenceHTML = row.Kadazan_Sentence
            ? `<div class="ai-sentence">
                 <strong>Pounayan (Example):</strong><br>
                 <em>${escapeHtml(row.Kadazan_Sentence)}</em><br>
                 <span style="font-size: 0.85rem; color: var(--text-muted);">${escapeHtml(row.Sentence_Translation || '')}</span>
               </div>`
            : '';

        const categoryLabel = row.Category ? `Category: <strong>${escapeHtml(row.Category)}</strong>` : 'Kadazan-Papar';
        const feedbackHref = buildFeedbackLink(row);

        card.innerHTML = `
            <div class="kadazan-root">
                <span>${escapeHtml(row.Root_Kadazan)}</span>
                ${audioHTML}
            </div>
            ${variationsHTML}
            <div class="translation-row">
                <span class="lang-badge badge-en">EN</span>
                <span class="translation-text">${escapeHtml(row.Clean_English)}</span> ${contextHTML}
            </div>
            <div class="translation-row">
                <span class="lang-badge badge-ms">MS</span>
                <span class="translation-text">${escapeHtml(row.Malay_Translation || '')}</span>
            </div>
            ${sentenceHTML}
            <div class="card-footer-actions">
                <span>${categoryLabel}</span>
                <a href="${feedbackHref}" class="feedback-link">💬 Suggest Fix / Audio</a>
            </div>
        `;
        resultsContainer.appendChild(card);
    });
}

// --- FEATURE 4: GAMIFIED QUIZ ENGINE ---
toggleQuizBtn.addEventListener('click', () => {
    isQuizMode = !isQuizMode;
    if (isQuizMode) {
        dictionarySection.classList.add('hidden');
        quizSection.classList.remove('hidden');
        toggleQuizBtn.innerText = "🔙 Back to Dictionary";

        quizScore = 0;
        quizStreak = 0;
        document.getElementById('quizScoreDisplay').innerText = `Score: ${quizScore}`;
        document.getElementById('quizStreakDisplay').innerText = `Streak: ${quizStreak} 🔥`;

        loadQuizQuestion();
    } else {
        dictionarySection.classList.remove('hidden');
        quizSection.classList.add('hidden');
        toggleQuizBtn.innerText = "Play Practice Quiz 🎮";
    }
});

function loadQuizQuestion() {
    currentQuizWord = dictionaryDatabase[Math.floor(Math.random() * dictionaryDatabase.length)];
    document.getElementById('quizTargetWord').innerText = currentQuizWord.Root_Kadazan;
    document.getElementById('quizFeedback').innerHTML = '';

    let options = [currentQuizWord.Clean_English];

    if (currentQuizWord.AI_Quiz_Distractor) {
        let distractors = currentQuizWord.AI_Quiz_Distractor.split(',').map(s => s.trim()).filter(Boolean);
        options = options.concat(distractors);
    }

    while (options.length < 4) {
        let randomChoice = dictionaryDatabase[Math.floor(Math.random() * dictionaryDatabase.length)].Clean_English;
        if (!options.includes(randomChoice)) options.push(randomChoice);
    }

    options = options.slice(0, 4).sort(() => Math.random() - 0.5);

    const optionsContainer = document.getElementById('quizOptionsContainer');
    optionsContainer.innerHTML = options.map(opt => {
        const safeOpt = opt.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
        return `<button class="quiz-opt-btn" onclick="checkQuizAnswer('${safeOpt}')">${escapeHtml(opt)}</button>`;
    }).join('');
}

window.checkQuizAnswer = function(selectedOption) {
    const feedback = document.getElementById('quizFeedback');
    const scoreDisplay = document.getElementById('quizScoreDisplay');
    const streakDisplay = document.getElementById('quizStreakDisplay');

    if (selectedOption === currentQuizWord.Clean_English) {
        quizScore += 10;
        quizStreak += 1;
        const earnedPoints = quizStreak >= 3 ? 15 : 10;
        if (quizStreak >= 3) quizScore += 5;

        scoreDisplay.innerText = `Score: ${quizScore}`;
        streakDisplay.innerText = `Streak: ${quizStreak} 🔥`;

        feedback.innerHTML = `<span class="feedback-correct">Otopot! +${earnedPoints}</span>`;

        setTimeout(loadQuizQuestion, 1200);
    } else {
        quizStreak = 0;
        streakDisplay.innerText = `Streak: ${quizStreak} 🔥`;

        feedback.innerHTML = `<span class="feedback-wrong">Try again! (Hint: MS - ${escapeHtml(currentQuizWord.Malay_Translation || '')})</span>`;
    }
};
