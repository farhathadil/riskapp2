// App State
const state = {
    risks: [],
    currentView: 'dashboard-view',
    searchTerm: '',
    severityFilter: 'all',
    statusFilter: 'all',
    charts: {
        severity: null,
        process: null
    },
    selectedRisks: new Set()
};

// DOM Elements
const elements = {
    sidebar: document.getElementById('sidebar'),
    navItems: document.querySelectorAll('.nav-item'),
    views: document.querySelectorAll('.view-section'),
    pageTitle: document.getElementById('page-title'),

    // Dashboard Stats
    totalRisks: document.getElementById('total-risks'),
    highRisks: document.getElementById('high-risks'),
    openActions: document.getElementById('open-actions'),
    avgScore: document.getElementById('avg-score'),

    // Table
    tableBody: document.getElementById('risk-table-body'),
    showingText: document.getElementById('showing-text'),
    searchInput: document.getElementById('search-input'),
    riskFilter: document.getElementById('risk-filter'),
    statusFilter: document.getElementById('status-filter'),

    // Modal
    addRiskBtn: document.getElementById('add-risk-btn'),
    modal: document.getElementById('modal-overlay'),
    closeModalBtn: document.getElementById('close-modal'),
    cancelModalBtn: document.getElementById('cancel-modal'),

    // Upload
    csvUpload: document.getElementById('csv-upload'),

    // Delete Actions
    deleteAllBtn: document.getElementById('delete-all-btn'),
    deleteSelectedBtn: document.getElementById('delete-selected-btn'),
    selectedCount: document.getElementById('selected-count'),
    selectAllCheckbox: document.getElementById('select-all-checkbox'),
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initModal();
    initFilters();
    initFileUpload();
    initDeleteOptions();
    loadData();
});

// --- Data Loading ---

async function loadData() {
    try {
        const response = await fetch('/api/risks');
        if (!response.ok) {
            throw new Error('Failed to fetch risks');
        }
        const risks = await response.json();
        state.risks = risks;
        updateDashboard();
        renderTable();
    } catch (error) {
        console.error('Error loading data:', error);
        alert('Failed to load risk data. Please ensure the server is running.');
    }
}

// Add new risk
async function addRisk(riskData) {
    try {
        const response = await fetch('/api/risks', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(riskData)
        });
        if (!response.ok) {
            throw new Error('Failed to add risk');
        }
        const result = await response.json();
        await loadData(); // Refresh data
        return result;
    } catch (error) {
        console.error('Error adding risk:', error);
        alert('Failed to add risk');
        throw error;
    }
}

// Update risk
async function updateRisk(id, riskData) {
    try {
        const response = await fetch(`/api/risks/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(riskData)
        });
        if (!response.ok) {
            throw new Error('Failed to update risk');
        }
        const result = await response.json();
        await loadData(); // Refresh data
        return result;
    } catch (error) {
        console.error('Error updating risk:', error);
        alert('Failed to update risk');
        throw error;
    }
}

// Delete risk
async function deleteRisk(id) {
    try {
        const response = await fetch(`/api/risks/${id}`, {
            method: 'DELETE'
        });
        if (!response.ok) {
            throw new Error('Failed to delete risk');
        }
        const result = await response.json();
        state.selectedRisks.delete(id);
        await loadData(); // Refresh data
        return result;
    } catch (error) {
        console.error('Error deleting risk:', error);
        alert('Failed to delete risk');
        throw error;
    }
}

// Delete all risks
async function deleteAllRisks() {
    try {
        const response = await fetch('/api/risks', {
            method: 'DELETE'
        });
        if (!response.ok) {
            throw new Error('Failed to delete all risks');
        }
        const result = await response.json();
        state.selectedRisks.clear();
        await loadData(); // Refresh data
        return result;
    } catch (error) {
        console.error('Error deleting all risks:', error);
        alert('Failed to delete all risks');
        throw error;
    }
}

function calculateRating(score) {
    if (score >= 15) return 'Critical';
    if (score >= 10) return 'High';
    if (score >= 6) return 'Medium';
    return 'Low';
}

// --- Rendering ---

function updateDashboard() {
    // Stats
    state.risks.forEach(r => {
        // Recalculate rating just in case
        r.rating = calculateRating(r.residualScore);
    });

    const total = state.risks.length;
    const high = state.risks.filter(r => ['High', 'Critical'].includes(r.rating)).length;
    const avg = total > 0 ? (state.risks.reduce((acc, r) => acc + r.residualScore, 0) / total).toFixed(1) : 0;

    elements.totalRisks.innerText = total;
    elements.highRisks.innerText = high;
    elements.avgScore.innerText = avg;

    // Just a mock for open actions for now
    elements.openActions.innerText = Math.floor(total * 0.8);

    renderCharts();
}

function renderCharts() {
    // Severity Chart
    const severityCounts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    state.risks.forEach(r => {
        if (severityCounts[r.rating] !== undefined) severityCounts[r.rating]++;
    });

    const ctxSeverity = document.getElementById('severityChart').getContext('2d');

    if (state.charts.severity) state.charts.severity.destroy();

    state.charts.severity = new Chart(ctxSeverity, {
        type: 'doughnut',
        data: {
            labels: ['Critical', 'High', 'Medium', 'Low'],
            datasets: [{
                data: [severityCounts.Critical, severityCounts.High, severityCounts.Medium, severityCounts.Low],
                backgroundColor: ['#ef4444', '#f97316', '#eab308', '#22c55e'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });

    // Process Chart
    const processCounts = {};
    state.risks.forEach(r => {
        const proc = r.process || 'Unknown';
        processCounts[proc] = (processCounts[proc] || 0) + 1;
    });

    const sortedProcesses = Object.entries(processCounts).sort((a, b) => b[1] - a[1]).slice(0, 5); // Top 5

    const ctxProcess = document.getElementById('processChart').getContext('2d');
    if (state.charts.process) state.charts.process.destroy();

    state.charts.process = new Chart(ctxProcess, {
        type: 'bar',
        data: {
            labels: sortedProcesses.map(p => p[0].length > 15 ? p[0].substring(0, 15) + '...' : p[0]),
            datasets: [{
                label: 'Risks per Process',
                data: sortedProcesses.map(p => p[1]),
                backgroundColor: '#3b82f6',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: { beginAtZero: true, ticks: { precision: 0 } }
            }
        }
    });
}

function renderTable() {
    const tbody = elements.tableBody;
    tbody.innerHTML = '';

    const filtered = getFilteredRisks();

    elements.showingText.innerText = `Showing ${filtered.length} of ${state.risks.length} risks`;

    filtered.forEach(risk => {
        const tr = document.createElement('tr');
        tr.className = `border-b border-slate-100 hover:bg-slate-50 transition-colors group ${state.selectedRisks.has(risk.id) ? 'bg-blue-50' : ''}`;

        tr.innerHTML = `
            <td class="p-4 w-4">
                <input type="checkbox" class="row-checkbox rounded border-slate-300 text-blue-600 focus:ring-blue-500" 
                    value="${risk.id}" ${state.selectedRisks.has(risk.id) ? 'checked' : ''}>
            </td>
            <td class="p-4 font-medium text-slate-900">${risk.id}</td>
            <td class="p-4">
                <div class="font-medium text-slate-800">${risk.title}</div>
                <div class="text-xs text-slate-500 mt-1 truncate max-w-xs">${risk.process}</div>
            </td>
            <td class="p-4 text-slate-600">${risk.owner}</td>
            <td class="p-4">
                <div class="flex items-center gap-2">
                    <span class="font-bold text-slate-700">${risk.residualScore}</span>
                    <div class="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div class="h-full ${getScoreColorClass(risk.residualScore)}" style="width: ${(risk.residualScore / 25) * 100}%"></div>
                    </div>
                </div>
            </td>
            <td class="p-4">
                <span class="badge badge-${risk.rating.toLowerCase()}">${risk.rating}</span>
            </td>
            <td class="p-4 text-center flex gap-2 justify-center">
                <button class="text-slate-400 hover:text-blue-600 transition-colors p-2 rounded hover:bg-blue-50">
                    <i class="fa-solid fa-pen-to-square"></i>
                </button>
                <button class="text-slate-400 hover:text-red-600 transition-colors p-2 rounded hover:bg-red-50 delete-btn" data-id="${risk.id}">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    attachTableListeners();
    updateSelectionUI();
}

function attachTableListeners() {
    // Row checkboxes
    document.querySelectorAll('.row-checkbox').forEach(cb => {
        cb.addEventListener('change', (e) => {
            const id = e.target.value;
            setRiskSelected(id, e.target.checked);
        });
    });

    // Individual Delete buttons
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            deleteRisk(id);
        });
    });
}

function getScoreColorClass(score) {
    if (score >= 15) return 'bg-red-500';
    if (score >= 10) return 'bg-orange-500';
    if (score >= 6) return 'bg-yellow-500';
    return 'bg-green-500';
}

// --- Interaction Handlers ---

function initNavigation() {
    elements.navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            // remove active class
            elements.navItems.forEach(nav => nav.classList.remove('active'));
            // add active class
            // if clicking icon or span, get parent a tag
            const targetEl = e.target.closest('a');
            targetEl.classList.add('active');

            const viewName = targetEl.getAttribute('data-target');
            switchView(viewName);
        });
    });
}

function switchView(viewName) {
    elements.views.forEach(view => {
        if (view.id === viewName) {
            view.classList.remove('hidden');
        } else {
            view.classList.add('hidden');
        }
    });

    // Update Title
    elements.pageTitle.innerText = viewName === 'dashboard-view' ? 'Dashboard' : 'Risk Register';
}

function initModal() {
    elements.addRiskBtn.addEventListener('click', () => {
        elements.modal.classList.remove('hidden');
    });

    [elements.closeModalBtn, elements.cancelModalBtn].forEach(btn => {
        btn.addEventListener('click', () => {
            elements.modal.classList.add('hidden');
        });
    });
}

function initDeleteOptions() {
    // Delete All
    elements.deleteAllBtn.addEventListener('click', async () => {
        if (state.risks.length === 0) return;
        if (confirm('Are you sure you want to delete ALL risks? This cannot be undone (until you re-import).')) {
            await deleteAllRisks();
        }
    });

    // Select All Checkbox
    elements.selectAllCheckbox.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        const visibleRisks = getFilteredRisks();

        if (isChecked) {
            visibleRisks.forEach(r => state.selectedRisks.add(r.id));
        } else {
            visibleRisks.forEach(r => state.selectedRisks.delete(r.id));
        }
        renderTable(); // Re-render to show checks
        updateSelectionUI();
    });

    // Delete Selected Button
    elements.deleteSelectedBtn.addEventListener('click', async () => {
        const count = state.selectedRisks.size;
        if (count === 0) return;

        if (confirm(`Delete ${count} selected risk(s)?`)) {
            const promises = Array.from(state.selectedRisks).map(id => deleteRisk(id));
            await Promise.all(promises);
        }
    });
}

// Logic Helpers

function getFilteredRisks() {
    return state.risks.filter(r => {
        const matchesSearch = r.title.toLowerCase().includes(state.searchTerm.toLowerCase()) ||
            r.id.toLowerCase().includes(state.searchTerm.toLowerCase());
        const matchesSeverity = state.severityFilter === 'all' || r.rating === state.severityFilter;
        return matchesSearch && matchesSeverity;
    });
}

function setRiskSelected(id, isSelected) {
    if (isSelected) state.selectedRisks.add(id);
    else state.selectedRisks.delete(id);

    updateSelectionUI();
    renderTable(); // Re-render to update row styling (highlight)
}

function updateSelectionUI() {
    const count = state.selectedRisks.size;
    elements.selectedCount.innerText = count;

    if (count > 0) {
        elements.deleteSelectedBtn.classList.remove('hidden');
    } else {
        elements.deleteSelectedBtn.classList.add('hidden');
    }

    // Update header checkbox
    const visibleRisks = getFilteredRisks();
    const allVisibleSelected = visibleRisks.length > 0 && visibleRisks.every(r => state.selectedRisks.has(r.id));
    elements.selectAllCheckbox.checked = allVisibleSelected;
    // Indeterminate state
    elements.selectAllCheckbox.indeterminate = visibleRisks.some(r => state.selectedRisks.has(r.id)) && !allVisibleSelected;
}


function initFilters() {
    elements.searchInput.addEventListener('input', (e) => {
        state.searchTerm = e.target.value;
        renderTable();
    });

    elements.riskFilter.addEventListener('change', (e) => {
        state.severityFilter = e.target.value;
        renderTable();
    });
}

function initFileUpload() {
    elements.csvUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const csvText = event.target.result;
            parseCSV(csvText);
            // Reset input so validation works if same file selected again
            e.target.value = '';
        };
        reader.readAsText(file);
    });
}

async function parseCSV(csvText) {
    try {
        // Create a Blob from the CSV text
        const blob = new Blob([csvText], { type: 'text/csv' });
        const formData = new FormData();
        formData.append('csvFile', blob, 'riskdata.csv');

        const response = await fetch('/api/import-csv', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to import CSV');
        }

        const result = await response.json();
        alert(result.message);
        await loadData(); // Refresh data
    } catch (error) {
        console.error('Error importing CSV:', error);
        alert('Failed to import CSV: ' + error.message);
    }
}
