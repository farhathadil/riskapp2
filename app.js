// App State
const state = {
    risks: [],
    currentView: 'dashboard-view',
    searchTerm: '',
    severityFilter: 'all',
    statusFilter: 'all',
    charts: {
        severity: null,
        process: null,
        heatmap: null,
        residualInherent: null,
        owner: null,
        trend: null,
        mitigation: null,
        velocity: null,
        control: null,
        aging: null,
        overdue: null,
        category: null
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

    // Risk Heatmap (Likelihood × Impact)
    const heatmapData = Array.from({ length: 5 }, () => Array(5).fill(0));
    state.risks.forEach(r => {
        const likelihoodIdx = r.likelihoodVal - 1; // 0-4
        const impactIdx = r.impactVal - 1; // 0-4
        if (likelihoodIdx >= 0 && likelihoodIdx < 5 && impactIdx >= 0 && impactIdx < 5) {
            heatmapData[likelihoodIdx][impactIdx]++;
        }
    });

    const ctxHeatmap = document.getElementById('heatmapChart').getContext('2d');
    if (state.charts.heatmap) state.charts.heatmap.destroy();
    state.charts.heatmap = new Chart(ctxHeatmap, {
        type: 'bar',
        data: {
            labels: ['Very Low', 'Low', 'Medium', 'High', 'Very High'],
            datasets: [
                {
                    label: 'Very Low',
                    data: heatmapData[0],
                    backgroundColor: 'rgba(34, 197, 94, 0.8)'
                },
                {
                    label: 'Low',
                    data: heatmapData[1],
                    backgroundColor: 'rgba(234, 179, 8, 0.8)'
                },
                {
                    label: 'Medium',
                    data: heatmapData[2],
                    backgroundColor: 'rgba(249, 115, 22, 0.8)'
                },
                {
                    label: 'High',
                    data: heatmapData[3],
                    backgroundColor: 'rgba(239, 68, 68, 0.8)'
                },
                {
                    label: 'Very High',
                    data: heatmapData[4],
                    backgroundColor: 'rgba(185, 28, 28, 0.8)'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    stacked: true
                },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    ticks: { precision: 0 }
                }
            }
        }
    });

    // Residual vs Inherent Risk
    const topRisks = state.risks.slice(0, 10);
    const ctxResidualInherent = document.getElementById('residualInherentChart').getContext('2d');
    if (state.charts.residualInherent) state.charts.residualInherent.destroy();
    state.charts.residualInherent = new Chart(ctxResidualInherent, {
        type: 'bar',
        data: {
            labels: topRisks.map(r => r.id.substring(0, 8)),
            datasets: [
                {
                    label: 'Inherent Score',
                    data: topRisks.map(r => r.inherentScore),
                    backgroundColor: '#f97316'
                },
                {
                    label: 'Residual Score',
                    data: topRisks.map(r => r.residualScore),
                    backgroundColor: '#3b82f6'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' }
            },
            scales: {
                y: { beginAtZero: true, max: 25 }
            }
        }
    });

    // Owner Workload
    const ownerCounts = {};
    state.risks.forEach(r => {
        const owner = r.owner || 'Unassigned';
        ownerCounts[owner] = (ownerCounts[owner] || 0) + 1;
    });

    const ctxOwner = document.getElementById('ownerChart').getContext('2d');
    if (state.charts.owner) state.charts.owner.destroy();
    state.charts.owner = new Chart(ctxOwner, {
        type: 'pie',
        data: {
            labels: Object.keys(ownerCounts),
            datasets: [{
                data: Object.values(ownerCounts),
                backgroundColor: ['#3b82f6', '#f97316', '#eab308', '#22c55e', '#ef4444', '#6366f1'],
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

    // Risk Exposure Trend
    const quarterCounts = { 'Q1': 0, 'Q2': 0, 'Q3': 0, 'Q4': 0 };
    const quarterScores = { 'Q1': 0, 'Q2': 0, 'Q3': 0, 'Q4': 0 };

    state.risks.forEach(r => {
        const quarterMatch = r.id.match(/Q(\d)/);
        if (quarterMatch) {
            const quarter = `Q${quarterMatch[1]}`;
            quarterCounts[quarter]++;
            quarterScores[quarter] += r.residualScore;
        }
    });

    const avgScores = Object.keys(quarterCounts).map(q => 
        quarterCounts[q] > 0 ? (quarterScores[q] / quarterCounts[q]).toFixed(1) : 0
    );

    const ctxTrend = document.getElementById('trendChart').getContext('2d');
    if (state.charts.trend) state.charts.trend.destroy();
    state.charts.trend = new Chart(ctxTrend, {
        type: 'line',
        data: {
            labels: Object.keys(quarterCounts),
            datasets: [{
                label: 'Avg Residual Score',
                data: avgScores,
                borderColor: '#3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' }
            },
            scales: {
                y: { beginAtZero: true, max: 25 }
            }
        }
    });

    // Mitigation Progress
    const statusCounts = { 'Open': 0, 'Closed': 0 };
    state.risks.forEach(r => {
        statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
    });

    const ctxMitigation = document.getElementById('mitigationChart').getContext('2d');
    if (state.charts.mitigation) state.charts.mitigation.destroy();
    state.charts.mitigation = new Chart(ctxMitigation, {
        type: 'doughnut',
        data: {
            labels: Object.keys(statusCounts),
            datasets: [{
                data: Object.values(statusCounts),
                backgroundColor: ['#ef4444', '#22c55e'],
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

    // Risk Velocity
    const velocityData = state.risks.map(r => ({
        x: r.likelihoodVal,
        y: r.residualScore
    }));

    const ctxVelocity = document.getElementById('velocityChart').getContext('2d');
    if (state.charts.velocity) state.charts.velocity.destroy();
    state.charts.velocity = new Chart(ctxVelocity, {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Risk Velocity',
                data: velocityData,
                backgroundColor: '#3b82f6',
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' }
            },
            scales: {
                x: {
                    title: { display: true, text: 'Likelihood' },
                    min: 1,
                    max: 5,
                    ticks: { stepSize: 1 }
                },
                y: {
                    title: { display: true, text: 'Residual Score' },
                    min: 0,
                    max: 25
                }
            }
        }
    });

    // Control Effectiveness
    const controlEffectiveness = { 'Significant': 0, 'Moderate': 0, 'Minor': 0, 'None': 0 };
    state.risks.forEach(r => {
        const reduction = r.inherentScore - r.residualScore;
        if (reduction >= 10) controlEffectiveness['Significant']++;
        else if (reduction >= 5) controlEffectiveness['Moderate']++;
        else if (reduction > 0) controlEffectiveness['Minor']++;
        else controlEffectiveness['None']++;
    });

    const ctxControl = document.getElementById('controlChart').getContext('2d');
    if (state.charts.control) state.charts.control.destroy();
    state.charts.control = new Chart(ctxControl, {
        type: 'doughnut',
        data: {
            labels: Object.keys(controlEffectiveness),
            datasets: [{
                data: Object.values(controlEffectiveness),
                backgroundColor: ['#22c55e', '#eab308', '#f97316', '#ef4444'],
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

    // Risk Aging
    const agingCounts = { '0-30 days': 0, '31-90 days': 0, '91-180 days': 0, '180+ days': 0 };
    state.risks.forEach(r => {
        const quarterMatch = r.id.match(/Q(\d)/);
        if (quarterMatch) {
            const quarter = parseInt(quarterMatch[1]);
            if (quarter === 3) agingCounts['0-30 days']++;
            else if (quarter === 2) agingCounts['31-90 days']++;
            else if (quarter === 1) agingCounts['91-180 days']++;
            else agingCounts['180+ days']++;
        } else {
            agingCounts['0-30 days']++;
        }
    });

    const ctxAging = document.getElementById('agingChart').getContext('2d');
    if (state.charts.aging) state.charts.aging.destroy();
    state.charts.aging = new Chart(ctxAging, {
        type: 'bar',
        data: {
            labels: Object.keys(agingCounts),
            datasets: [{
                label: 'Number of Risks',
                data: Object.values(agingCounts),
                backgroundColor: '#6366f1',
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

    // Overdue Mitigation
    const overdueRisks = state.risks.filter(r => r.residualScore >= 10 && r.status === 'Open');
    const overdueCounts = { 'High (10-14)': 0, 'Critical (15-20)': 0, 'Extreme (20+)': 0 };
    overdueRisks.forEach(r => {
        if (r.residualScore >= 20) overdueCounts['Extreme (20+)']++;
        else if (r.residualScore >= 15) overdueCounts['Critical (15-20)']++;
        else overdueCounts['High (10-14)']++;
    });

    const ctxOverdue = document.getElementById('overdueChart').getContext('2d');
    if (state.charts.overdue) state.charts.overdue.destroy();
    state.charts.overdue = new Chart(ctxOverdue, {
        type: 'bar',
        data: {
            labels: Object.keys(overdueCounts),
            datasets: [{
                label: 'Overdue Risks',
                data: Object.values(overdueCounts),
                backgroundColor: '#ef4444',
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

    // Category Distribution
    const categoryCounts = { 'Financial': 0, 'Operational': 0, 'Compliance': 0, 'Strategic': 0, 'Reputational': 0 };
    state.risks.forEach(r => {
        const process = r.process || 'Unknown';
        if (categoryCounts[process] !== undefined) {
            categoryCounts[process]++;
        } else {
            categoryCounts['Operational']++; // Default to operational
        }
    });

    const ctxCategory = document.getElementById('categoryChart').getContext('2d');
    if (state.charts.category) state.charts.category.destroy();
    state.charts.category = new Chart(ctxCategory, {
        type: 'doughnut',
        data: {
            labels: Object.keys(categoryCounts),
            datasets: [{
                data: Object.values(categoryCounts),
                backgroundColor: ['#3b82f6', '#f97316', '#eab308', '#22c55e', '#ef4444'],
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
        // Reset form fields
        document.getElementById('add-risk-form').reset();
    });

    [elements.closeModalBtn, elements.cancelModalBtn].forEach(btn => {
        btn.addEventListener('click', () => {
            elements.modal.classList.add('hidden');
        });
    });

    // Save Risk button
    document.getElementById('save-risk-btn').addEventListener('click', async () => {
        await saveNewRisk();
    });

    // Submit form on Enter key
    document.getElementById('add-risk-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveNewRisk();
    });
}

async function saveNewRisk() {
    try {
        // Get form values
        const riskData = {
            id: document.getElementById('risk-id').value,
            process: document.getElementById('risk-process').value,
            title: document.getElementById('risk-title').value,
            implication: document.getElementById('risk-implication').value,
            owner: document.getElementById('risk-owner').value,
            status: document.getElementById('risk-status').value,
            likelihood: document.getElementById('risk-likelihood').value,
            likelihoodVal: getLikelihoodValue(document.getElementById('risk-likelihood').value),
            impact: document.getElementById('risk-impact').value,
            impactVal: getImpactValue(document.getElementById('risk-impact').value),
            inherentScore: parseFloat(document.getElementById('risk-inherent').value) || 0,
            residualScore: parseFloat(document.getElementById('risk-residual').value) || 0
        };

        // Validate form
        if (!validateRiskData(riskData)) {
            alert('Please fill in all required fields');
            return;
        }

        // Add the risk
        await addRisk(riskData);

        // Close the modal
        elements.modal.classList.add('hidden');

        // Show success message
        alert('Risk added successfully!');
    } catch (error) {
        console.error('Error saving risk:', error);
        alert('Failed to save risk');
    }
}

function getLikelihoodValue(likelihood) {
    const values = {
        'Very Low': 1,
        'Low': 2,
        'Medium': 3,
        'High': 4,
        'Very High': 5
    };
    return values[likelihood] || 0;
}

function getImpactValue(impact) {
    const values = {
        'Very Low': 1,
        'Low': 2,
        'Medium': 3,
        'High': 4,
        'Very High': 5
    };
    return values[impact] || 0;
}

function validateRiskData(riskData) {
    return riskData.id && riskData.process && riskData.title && 
           riskData.implication && riskData.owner && riskData.status && 
           riskData.likelihood && riskData.impact && !isNaN(riskData.inherentScore) && 
           !isNaN(riskData.residualScore);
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
