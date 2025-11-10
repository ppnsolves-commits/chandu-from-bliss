// Global variables
let currentPage = 1;
let currentSearch = '';
let currentPreviewId = null;
let deleteId = null;
const pageSize = 20;

// Check authentication on load
window.addEventListener('DOMContentLoaded', async () => {
    await checkAuth();
});

// Check authentication status
async function checkAuth() {
    try {
        const response = await fetch('/api/check-auth');
        const data = await response.json();
        
        if (data.authenticated) {
            document.getElementById('userInfo').textContent = `Logged in as: ${data.username || 'Admin'}`;
            showDashboard();
            loadForms();
        } else {
            showLogin();
        }
    } catch (error) {
        showLogin();
    }
}

// Show login screen
function showLogin() {
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('adminDashboard').style.display = 'none';
}

// Show dashboard
function showDashboard() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('adminDashboard').style.display = 'block';
}

// Login form handler
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const username = document.getElementById('loginUsername').value;
    const password = document.getElementById('loginPassword').value;
    const errorDiv = document.getElementById('loginError');
    
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        });
        
        const data = await response.json();
        
        if (response.ok && data.success) {
            // Get user info
            const authResponse = await fetch('/api/check-auth');
            const authData = await authResponse.json();
            if (authData.authenticated) {
                document.getElementById('userInfo').textContent = `Logged in as: ${authData.username || 'Admin'}`;
            }
            showDashboard();
            loadForms();
            errorDiv.style.display = 'none';
        } else {
            errorDiv.textContent = data.error || 'Invalid credentials';
            errorDiv.style.display = 'block';
        }
    } catch (error) {
        errorDiv.textContent = 'Login failed. Please try again.';
        errorDiv.style.display = 'block';
    }
});

// Logout handler
document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
        await fetch('/api/logout', { method: 'POST' });
        showLogin();
        currentPage = 1;
        currentSearch = '';
    } catch (error) {
        // Logout error handled silently
    }
});

// Stats function removed

// Load forms
async function loadForms() {
    const tbody = document.getElementById('formsTableBody');
    tbody.innerHTML = '<tr><td colspan="8" class="loading-text">Loading forms...</td></tr>';
    
    try {
        const url = `/api/forms?page=${currentPage}&pageSize=${pageSize}${currentSearch ? `&search=${encodeURIComponent(currentSearch)}` : ''}`;
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.rows && data.rows.length > 0) {
            tbody.innerHTML = data.rows.map(row => `
                <tr>
                    <td>${row.id}</td>
                    <td>${escapeHtml(row.name || '-')}</td>
                    <td>${escapeHtml(row.email || '-')}</td>
                    <td>${escapeHtml(row.mobile || '-')}</td>
                    <td>${escapeHtml(row.resident_status || '-')}</td>
                    <td>${escapeHtml(row.typology_selection || '-')}</td>
                    <td>${formatDate(row.created_at)}</td>
                    <td>
                        <div class="action-buttons-cell">
                            <button onclick="viewForm(${row.id})" class="btn-small btn-view">View</button>
                            <button onclick="deleteForm(${row.id})" class="btn-small btn-delete">Delete</button>
                        </div>
                    </td>
                </tr>
            `).join('');
            
            // Update pagination
            updatePagination(data);
        } else {
            tbody.innerHTML = '<tr><td colspan="8" class="loading-text">No forms found</td></tr>';
            updatePagination({ total: 0, page: 1, totalPages: 1 });
        }
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="8" class="loading-text">Error loading forms</td></tr>';
    }
}

// Update pagination controls
function updatePagination(data) {
    const { total, page, totalPages } = data;
    
    document.getElementById('paginationInfo').textContent = 
        `Showing ${((page - 1) * pageSize) + 1} - ${Math.min(page * pageSize, total)} of ${total}`;
    
    document.getElementById('pageInfo').textContent = `Page ${page} of ${totalPages}`;
    
    document.getElementById('prevPageBtn').disabled = page <= 1;
    document.getElementById('nextPageBtn').disabled = page >= totalPages;
}

// Pagination handlers
document.getElementById('prevPageBtn').addEventListener('click', () => {
    if (currentPage > 1) {
        currentPage--;
        loadForms();
    }
});

document.getElementById('nextPageBtn').addEventListener('click', () => {
    currentPage++;
    loadForms();
});

// Search handler
document.getElementById('searchBtn').addEventListener('click', () => {
    currentSearch = document.getElementById('searchInput').value.trim();
    currentPage = 1;
    loadForms();
});

// Clear search functionality removed - search clears automatically when input is empty

// Enter key search
document.getElementById('searchInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        document.getElementById('searchBtn').click();
    }
});

// Refresh handler
document.getElementById('refreshBtn').addEventListener('click', () => {
    loadForms();
});

// View form (preview)
async function viewForm(id) {
    currentPreviewId = id;
    const modal = document.getElementById('previewModal');
    const content = document.getElementById('previewContent');
    
    content.innerHTML = '<div class="loading-text">Loading preview...</div>';
    modal.style.display = 'flex';
    
    try {
        const response = await fetch(`/api/forms/${id}`);
        const form = await response.json();
        
        content.innerHTML = generatePreviewHTML(form);
    } catch (error) {
        content.innerHTML = '<div class="error-text">Error loading preview</div>';
    }
}

// Generate preview HTML matching PDF format
function generatePreviewHTML(form) {
    const formatCheckbox = (value, checkedValue) => {
        return value === checkedValue ? '☑' : '☐';
    };
    
    return `
        <div class="preview-content" style="font-family: Arial, sans-serif; font-size: 12px; line-height: 1.6;">
            <div style="text-align: center; border: 2px solid #000; padding: 12px; margin-bottom: 20px; background: white;">
                <div style="font-size: 18px; font-weight: bold; letter-spacing: 1px; margin-bottom: 4px;">CUSTOMER MARKET SURVEY FORM</div>
                <div style="font-size: 11px; font-style: italic;">Market survey to understand customer pain-points and preferences for upcoming projects</div>
            </div>
            
            <!-- Personal Information -->
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; border: 1.5px solid #000;">
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold; width: 20%;">Name</td>
                    <td colspan="3" style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.name || '-')}</td>
                </tr>
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Email Address</td>
                    <td colspan="3" style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.email || '-')}</td>
                </tr>
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Mobile Number</td>
                    <td style="border: 1.5px solid #000; padding: 8px; width: 30%;">${escapeHtml(form.mobile || '-')}</td>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold; width: 20%;">Telephone</td>
                    <td style="border: 1.5px solid #000; padding: 8px; width: 30%;">${escapeHtml(form.telephone || '-')}</td>
                </tr>
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Date of Birth</td>
                    <td colspan="3" style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.dob || '-')}</td>
                </tr>
            </table>
            
            <!-- Address Section -->
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; border: 1.5px solid #000;">
                <tr>
                    <td colspan="4" style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">
                        Resident Status (Indian/NRI): 
                        <span style="margin-left: 10px;">${formatCheckbox(form.resident_status, 'Indian')} Indian</span>
                        <span style="margin-left: 15px;">${formatCheckbox(form.resident_status, 'NRI')} NRI</span>
                    </td>
                </tr>
                <tr>
                    <td colspan="4" style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Contact Address</td>
                </tr>
                <tr>
                    <td colspan="4" style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.contact_address || '-')}</td>
                </tr>
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold; width: 20%;">City</td>
                    <td style="border: 1.5px solid #000; padding: 8px; width: 30%;">${escapeHtml(form.contact_city || '-')}</td>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold; width: 20%;">Pin Code</td>
                    <td style="border: 1.5px solid #000; padding: 8px; width: 30%;">${escapeHtml(form.contact_pincode || '-')}</td>
                </tr>
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">State</td>
                    <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.contact_state || '-')}</td>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Country</td>
                    <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.contact_country || '-')}</td>
                </tr>
                <tr>
                    <td colspan="4" style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Permanent Address</td>
                </tr>
                <tr>
                    <td colspan="4" style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.permanent_address || '-')}</td>
                </tr>
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">City</td>
                    <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.permanent_city || '-')}</td>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Pin Code</td>
                    <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.permanent_pincode || '-')}</td>
                </tr>
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">State</td>
                    <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.permanent_state || '-')}</td>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Country</td>
                    <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.permanent_country || '-')}</td>
                </tr>
            </table>
            
            <!-- KYC Details -->
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; border: 1.5px solid #000;">
                <thead>
                    <tr>
                        <th colspan="2" style="border: 1.5px solid #000; padding: 8px; text-align: center; background: #e8e8e8;">KYC details</th>
                        <th style="border: 1.5px solid #000; padding: 8px; text-align: center; background: #e8e8e8;">KYC Details Attached (Yes/No)</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold; width: 30%;">PAN Number</td>
                        <td style="border: 1.5px solid #000; padding: 8px; width: 40%;">${escapeHtml(form.pan || '-')}</td>
                        <td rowspan="5" style="border: 1.5px solid #000; padding: 8px; text-align: center; vertical-align: middle;">
                            <div style="display: flex; flex-direction: column; gap: 10px;">
                                <span>${formatCheckbox(form.kyc_attached, 'Yes')} Yes</span>
                                <span>${formatCheckbox(form.kyc_attached, 'No')} No</span>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Aadhaar Number</td>
                        <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.aadhaar || '-')}</td>
                    </tr>
                    <tr>
                        <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Passport Number<br><span style="font-size: 9px; font-weight: normal;">(if NRI Citizen)</span></td>
                        <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.passport || '-')}</td>
                    </tr>
                    <tr>
                        <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Any Other<br>Address Proof</td>
                        <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.other_proof || '-')}</td>
                    </tr>
                    <tr>
                        <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold;">Photograph Attached</td>
                        <td style="border: 1.5px solid #000; padding: 8px;">
                            <span>${formatCheckbox(form.photo_attached, 'Yes')} Yes</span>
                            <span style="margin-left: 15px;">${formatCheckbox(form.photo_attached, 'No')} No</span>
                        </td>
                    </tr>
                </tbody>
            </table>
            
            <!-- Professional Details -->
            <div style="font-weight: bold; font-size: 12px; margin: 15px 0 8px 0; padding: 8px; background: #f5f5f5; border-left: 4px solid #000;">
                Professional Details (Please tick the relevant one)
            </div>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; border: 1.5px solid #000;">
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; text-align: center; width: 20%;">
                        ${formatCheckbox(form.profession, 'Service')} Service
                    </td>
                    <td style="border: 1.5px solid #000; padding: 8px; text-align: center; width: 20%;">
                        ${formatCheckbox(form.profession, 'Business')} Business
                    </td>
                    <td style="border: 1.5px solid #000; padding: 8px; text-align: center; width: 20%;">
                        ${formatCheckbox(form.profession, 'Doctor')} Doctor
                    </td>
                    <td style="border: 1.5px solid #000; padding: 8px; text-align: center; width: 20%;">
                        ${formatCheckbox(form.profession, 'Consultant')} Consultant
                    </td>
                    <td style="border: 1.5px solid #000; padding: 8px; text-align: center; width: 20%;">
                        ${formatCheckbox(form.profession, 'Engineer/Lawyer')} Engineer/Lawyer
                    </td>
                </tr>
            </table>
            <div style="display: flex; gap: 20px; margin-bottom: 15px;">
                <div style="flex: 1;">
                    <strong>Company Name:</strong> ${escapeHtml(form.company_name || '-')}
                </div>
                <div style="flex: 1;">
                    <strong>Work Location:</strong> ${escapeHtml(form.work_location || '-')}
                </div>
            </div>
            
            <!-- Purchase Purpose -->
            <div style="font-weight: bold; font-size: 12px; margin: 15px 0 8px 0; padding: 8px; background: #f5f5f5; border-left: 4px solid #000;">
                What would be your purpose of purchase?
            </div>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; border: 1.5px solid #000;">
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; text-align: center; width: 50%;">
                        ${formatCheckbox(form.purchase_purpose, 'End Use')} End Use
                    </td>
                    <td style="border: 1.5px solid #000; padding: 8px; text-align: center; width: 50%;">
                        ${formatCheckbox(form.purchase_purpose, 'Investment')} Investment
                    </td>
                </tr>
            </table>
            
            <!-- Typology Selection -->
            <div style="font-weight: bold; font-size: 12px; margin: 15px 0 8px 0; padding: 8px; background: #f5f5f5; border-left: 4px solid #000;">
                Selected Typology
            </div>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; border: 1.5px solid #000;">
                <tr>
                    <td style="border: 1.5px solid #000; padding: 8px; font-weight: bold; width: 30%;">Preferred Typology</td>
                    <td style="border: 1.5px solid #000; padding: 8px; width: 70%;">${escapeHtml(form.typology_selection || 'Not specified')}</td>
                </tr>
            </table>
            
            <!-- Unit Preference -->
            <div style="font-weight: bold; font-size: 12px; margin: 15px 0 8px 0; padding: 8px; background: #f5f5f5; border-left: 4px solid #000;">
                What would be your preference?
            </div>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; border: 1.5px solid #000;">
                <thead>
                    <tr>
                        <th style="border: 1.5px solid #000; padding: 8px; text-align: center; background: #e8e8e8; width: 50%;">Unit Preference</th>
                        <th style="border: 1.5px solid #000; padding: 8px; text-align: center; background: #e8e8e8; width: 50%;">Floor Band</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.unit_preference || '-')}</td>
                        <td style="border: 1.5px solid #000; padding: 8px;">${escapeHtml(form.floor_band || '-')}</td>
                    </tr>
                </tbody>
            </table>
            
            <div style="margin-top: 20px; text-align: right; font-size: 10px; border-top: 1px solid #999; padding-top: 8px;">
                <strong>Form ID:</strong> ${form.id || ''}<br>
                <strong>Submitted on:</strong> ${formatDate(form.created_at)}
            </div>
        </div>
    `;
}

// Close preview modal
function closePreviewModal() {
    document.getElementById('previewModal').style.display = 'none';
    currentPreviewId = null;
}

// Download PDF
async function downloadPDF(id) {
    try {
        const response = await fetch(`/api/forms/${id}/pdf`);
        if (response.ok) {
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `form_${id}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        } else {
            alert('Failed to download PDF');
        }
    } catch (error) {
        alert('Error downloading PDF');
    }
}

// Download Excel
async function downloadExcel(id) {
    try {
        const response = await fetch(`/api/export/excel/${id}`);
        if (response.ok) {
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `form_${id}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        } else {
            alert('Failed to download Excel');
        }
    } catch (error) {
        alert('Error downloading Excel');
    }
}

// Export all to Excel
document.getElementById('exportAllBtn').addEventListener('click', async () => {
    const btn = document.getElementById('exportAllBtn');
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Exporting...';
    
    try {
        const response = await fetch('/api/export/excel-all');
        if (response.ok) {
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `All_Survey_Forms_${new Date().toISOString().split('T')[0]}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        } else {
            alert('Failed to export all forms');
        }
    } catch (error) {
        alert('Error exporting all forms');
    } finally {
        btn.disabled = false;
        btn.textContent = originalText;
    }
});

// Delete form
function deleteForm(id) {
    deleteId = id;
    document.getElementById('deleteModal').style.display = 'flex';
}

// Confirm delete
async function confirmDelete() {
    if (!deleteId) return;
    
    try {
        const response = await fetch(`/api/forms/${deleteId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            closeDeleteModal();
            loadForms();
        } else {
            alert('Failed to delete form');
        }
    } catch (error) {
        alert('Error deleting form');
    }
}

// Close delete modal
function closeDeleteModal() {
    document.getElementById('deleteModal').style.display = 'none';
    deleteId = null;
}

// Utility functions
function escapeHtml(text) {
    if (!text) return '-';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
}

// Close modals on outside click
window.addEventListener('click', (e) => {
    const previewModal = document.getElementById('previewModal');
    const deleteModal = document.getElementById('deleteModal');
    
    if (e.target === previewModal) {
        closePreviewModal();
    }
    if (e.target === deleteModal) {
        closeDeleteModal();
    }
});

