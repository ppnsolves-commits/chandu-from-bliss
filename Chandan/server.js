const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const session = require('express-session');
const { body, validationResult } = require('express-validator');
const puppeteer = require('puppeteer');
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 5173;

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static('public'));

// Session configuration
app.use(session({
    secret: 'bliss-godrej-secret-key-2025',
    resave: false,
    saveUninitialized: false,
    cookie: { 
        maxAge: 1000 * 60 * 60 * 24, // 24 hours
        httpOnly: true 
    }
}));

// Initialize SQLite Database
const dbPath = path.join(__dirname, 'db', 'form_submissions.db');
if (!fs.existsSync(path.join(__dirname, 'db'))) {
    fs.mkdirSync(path.join(__dirname, 'db'));
}

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        // Database connection error handled silently
    } else {
        initDatabase();
    }
});

// Enable WAL mode for better concurrency
db.run('PRAGMA journal_mode = WAL;');

// Initialize Database Schema
function initDatabase() {
    // First, check if table exists and needs migration
    db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='survey_responses'", (err, row) => {
        if (err) {
            return;
        }
        
        if (row) {
            // Table exists, check if migration is needed
            db.all("PRAGMA table_info(survey_responses)", (err, columns) => {
                if (err) {
                    return;
                }
                
                const columnNames = columns.map(col => col.name);
                const hasNewColumn = columnNames.includes('typology_selection');
                const hasOldColumns = columnNames.includes('price_2bhk_premium') || 
                                     columnNames.includes('price_2bhk_luxe') ||
                                     columnNames.includes('price_3bhk_premium') ||
                                     columnNames.includes('price_3bhk_luxe') ||
                                     columnNames.includes('sources') ||
                                     columnNames.includes('source_other_text');
                
                if (!hasNewColumn || hasOldColumns) {
                    migrateDatabase();
                } else {
                    createIndexes();
                }
            });
        } else {
            // Table doesn't exist, create it
            createTable();
        }
    });
}

// Create new table with updated schema
function createTable() {
    db.run(`
        CREATE TABLE IF NOT EXISTS survey_responses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            mobile TEXT NOT NULL,
            telephone TEXT,
            dob TEXT,
            resident_status TEXT,
            contact_address TEXT,
            contact_city TEXT,
            contact_pincode TEXT,
            contact_state TEXT,
            contact_country TEXT,
            permanent_address TEXT,
            permanent_city TEXT,
            permanent_pincode TEXT,
            permanent_state TEXT,
            permanent_country TEXT,
            pan TEXT,
            aadhaar TEXT,
            passport TEXT,
            other_proof TEXT,
            kyc_attached TEXT,
            photo_attached TEXT,
            profession TEXT,
            company_name TEXT,
            work_location TEXT,
            purchase_purpose TEXT,
            typology_selection TEXT,
            unit_preference TEXT,
            floor_band TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, (err) => {
        if (!err) {
            createIndexes();
        }
    });
}

// Migrate existing table to new schema
function migrateDatabase() {
    // Create backup table
    db.run(`
        CREATE TABLE IF NOT EXISTS survey_responses_backup AS 
        SELECT * FROM survey_responses
    `, (err) => {
        if (err) {
            return;
        }
        
        // Drop old table
        db.run('DROP TABLE IF EXISTS survey_responses', (err) => {
            if (err) {
                return;
            }
            
            // Create new table
            createTable();
        });
    });
}

// Create indexes for performance
function createIndexes() {
    db.run('CREATE INDEX IF NOT EXISTS idx_name ON survey_responses(name)');
    db.run('CREATE INDEX IF NOT EXISTS idx_mobile ON survey_responses(mobile)');
    db.run('CREATE INDEX IF NOT EXISTS idx_email ON survey_responses(email)');
    db.run('CREATE INDEX IF NOT EXISTS idx_created_at ON survey_responses(created_at)');
}

// Admin credentials (hashed)
const ADMIN_CREDENTIALS = {
    username: 'Bliss@Godrej',
    // Password: Banglore7274@A_bliss
    passwordHash: '$2b$10$5KJSP71vlbj5qPlvNLivjenUtFnLjTlHU/GIq3poik6gXZ49A5Ou6'
};

// Auth middleware
function isAuthenticated(req, res, next) {
    if (req.session && req.session.authenticated) {
        return next();
    }
    res.status(401).json({ error: 'Unauthorized' });
}

// ==================== ROUTES ====================

// 1. POST /api/submit - Submit new form
app.post('/api/submit', [
    body('name').notEmpty().trim(),
    body('email').isEmail(),
    body('mobile').notEmpty().trim()
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }

    const data = req.body;
    
    const sql = `
        INSERT INTO survey_responses (
            name, email, mobile, telephone, dob,
            resident_status, contact_address, contact_city, contact_pincode, 
            contact_state, contact_country,
            permanent_address, permanent_city, permanent_pincode, 
            permanent_state, permanent_country,
            pan, aadhaar, passport, other_proof, kyc_attached, photo_attached,
            profession, company_name, work_location, purchase_purpose,
            typology_selection, unit_preference, floor_band
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const params = [
        data.name, data.email, data.mobile, data.telephone, data.dob,
        data.resident_status, data.contact_address, data.contact_city, 
        data.contact_pincode, data.contact_state, data.contact_country,
        data.permanent_address, data.permanent_city, data.permanent_pincode,
        data.permanent_state, data.permanent_country,
        data.pan, data.aadhaar, data.passport, data.other_proof, 
        data.kyc_attached, data.photo_attached,
        data.profession, data.company_name, data.work_location, data.purchase_purpose,
        data.typology_selection, data.unit_preference, data.floor_band
    ];

    db.run(sql, params, function(err) {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        res.json({ ok: true, id: this.lastID });
    });
});

// 2. POST /api/login - Admin login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    
    if (username === ADMIN_CREDENTIALS.username) {
        const match = await bcrypt.compare(password, ADMIN_CREDENTIALS.passwordHash);
        if (match) {
            req.session.authenticated = true;
            req.session.username = username;
            return res.json({ success: true });
        }
    }
    res.status(401).json({ error: 'Invalid credentials' });
});

// 3. POST /api/logout - Admin logout
app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// 4. GET /api/check-auth - Check if authenticated
app.get('/api/check-auth', (req, res) => {
    if (req.session && req.session.authenticated) {
        res.json({ authenticated: true, username: req.session.username });
    } else {
        res.json({ authenticated: false });
    }
});

// 5. GET /api/forms - Get all forms with pagination and search
app.get('/api/forms', isAuthenticated, (req, res) => {
    const search = req.query.search || '';
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 20;
    const offset = (page - 1) * pageSize;

    let sql = 'SELECT * FROM survey_responses';
    let countSql = 'SELECT COUNT(*) as total FROM survey_responses';
    let params = [];

    if (search) {
        sql += ' WHERE name LIKE ? OR mobile LIKE ? OR email LIKE ?';
        countSql += ' WHERE name LIKE ? OR mobile LIKE ? OR email LIKE ?';
        const searchParam = `%${search}%`;
        params = [searchParam, searchParam, searchParam];
    }

    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(pageSize, offset);

    // Get total count
    db.get(countSql, search ? params.slice(0, 3) : [], (err, countRow) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }

        // Get paginated results
        db.all(sql, params, (err, rows) => {
            if (err) {
                return res.status(500).json({ error: 'Database error' });
            }

            res.json({
                total: countRow.total,
                page,
                pageSize,
                totalPages: Math.ceil(countRow.total / pageSize),
                rows
            });
        });
    });
});

// 6. GET /api/forms/:id - Get single form
app.get('/api/forms/:id', isAuthenticated, (req, res) => {
    db.get('SELECT * FROM survey_responses WHERE id = ?', [req.params.id], (err, row) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        if (!row) {
            return res.status(404).json({ error: 'Form not found' });
        }
        res.json(row);
    });
});

// 7. DELETE /api/forms/:id - Delete form
app.delete('/api/forms/:id', isAuthenticated, (req, res) => {
    db.run('DELETE FROM survey_responses WHERE id = ?', [req.params.id], function(err) {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        if (this.changes === 0) {
            return res.status(404).json({ error: 'Form not found' });
        }
        res.json({ success: true, deleted: this.changes });
    });
});

// 7.5. GET /api/forms/:id/preview-html - Get HTML preview (for debugging)
app.get('/api/forms/:id/preview-html', isAuthenticated, (req, res) => {
    db.get('SELECT * FROM survey_responses WHERE id = ?', [req.params.id], (err, row) => {
        if (err || !row) {
            return res.status(404).json({ error: 'Form not found' });
        }
        
        const htmlContent = generatePDFHTML(row);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(htmlContent);
    });
});

// 8. GET /api/forms/:id/pdf - Generate and download PDF
app.get('/api/forms/:id/pdf', isAuthenticated, async (req, res) => {
    db.get('SELECT * FROM survey_responses WHERE id = ?', [req.params.id], async (err, row) => {
        if (err || !row) {
            return res.status(404).json({ error: 'Form not found' });
        }

        try {
            const htmlContent = generatePDFHTML(row);
            
            if (!htmlContent || htmlContent.length === 0) {
                throw new Error('HTML content is empty');
            }
            
            const browser = await puppeteer.launch({
                headless: 'new',
                args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
            });
            
            const page = await browser.newPage();
            
            // Set viewport for consistent rendering
            await page.setViewport({ width: 1200, height: 1600 });
            
            await page.setContent(htmlContent, { 
                waitUntil: 'networkidle0',
                timeout: 30000
            });
            
            // Wait for fonts and styles to load
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            // Generate PDF
            const pdfBuffer = await page.pdf({
                format: 'A4',
                printBackground: true,
                margin: {
                    top: '10mm',
                    right: '10mm',
                    bottom: '10mm',
                    left: '10mm'
                },
                preferCSSPageSize: false,
                displayHeaderFooter: false
            });
            
            await browser.close();
            
            // Validate PDF buffer
            if (!pdfBuffer || pdfBuffer.length === 0) {
                throw new Error('PDF buffer is empty');
            }
            
            // Ensure it's a proper Buffer
            const buffer = Buffer.isBuffer(pdfBuffer) ? pdfBuffer : Buffer.from(pdfBuffer);
            
            // Check if it's a valid PDF (starts with %PDF)
            if (buffer.length < 4) {
                throw new Error('PDF buffer too short');
            }
            
            const bufferStr = buffer.toString('ascii', 0, 4);
            if (bufferStr !== '%PDF') {
                throw new Error('Invalid PDF buffer generated - not a valid PDF file');
            }
            
            const filename = `${(row.name || 'form').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '')}_survey_form.pdf`;
            
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Content-Length', buffer.length);
            res.send(buffer);
        } catch (error) {
            res.status(500).json({ error: 'PDF generation failed: ' + error.message });
        }
    });
});

// Stats endpoint removed

// 10. GET /api/export/excel/:id - Export single form to Excel
app.get('/api/export/excel/:id', isAuthenticated, async (req, res) => {
    db.get('SELECT * FROM survey_responses WHERE id = ?', [req.params.id], async (err, row) => {
        if (err || !row) {
            return res.status(404).json({ error: 'Form not found' });
        }

        try {
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Survey Form');

            // Add header
            worksheet.mergeCells('A1:B1');
            worksheet.getCell('A1').value = 'CUSTOMER MARKET SURVEY FORM';
            worksheet.getCell('A1').font = { bold: true, size: 14 };
            worksheet.getCell('A1').alignment = { horizontal: 'center' };

            // Add data
            let rowNum = 3;
            const addRow = (label, value) => {
                worksheet.getCell(`A${rowNum}`).value = label;
                worksheet.getCell(`A${rowNum}`).font = { bold: true };
                worksheet.getCell(`B${rowNum}`).value = value || '-';
                rowNum++;
            };

            addRow('ID', row.id);
            addRow('Name', row.name);
            addRow('Email', row.email);
            addRow('Mobile', row.mobile);
            addRow('Telephone', row.telephone);
            addRow('Date of Birth', row.dob);
            addRow('Resident Status', row.resident_status);
            rowNum++;
            addRow('Contact Address', row.contact_address);
            addRow('City', row.contact_city);
            addRow('Pin Code', row.contact_pincode);
            addRow('State', row.contact_state);
            addRow('Country', row.contact_country);
            rowNum++;
            addRow('Permanent Address', row.permanent_address);
            addRow('City', row.permanent_city);
            addRow('Pin Code', row.permanent_pincode);
            addRow('State', row.permanent_state);
            addRow('Country', row.permanent_country);
            rowNum++;
            addRow('PAN', row.pan);
            addRow('Aadhaar', row.aadhaar);
            addRow('Passport', row.passport);
            addRow('Other Proof', row.other_proof);
            addRow('KYC Attached', row.kyc_attached);
            addRow('Photo Attached', row.photo_attached);
            rowNum++;
            addRow('Profession', row.profession);
            addRow('Company Name', row.company_name);
            addRow('Work Location', row.work_location);
            addRow('Purchase Purpose', row.purchase_purpose);
            rowNum++;
            addRow('Typology Selection', row.typology_selection);
            rowNum++;
            addRow('Unit Preference', row.unit_preference);
            addRow('Floor Band', row.floor_band);
            addRow('Submitted At', new Date(row.created_at).toLocaleString('en-IN'));

            // Set column widths
            worksheet.getColumn('A').width = 30;
            worksheet.getColumn('B').width = 50;

            // Generate buffer
            const buffer = await workbook.xlsx.writeBuffer();
            const filename = `${row.name.replace(/\s+/g, '_')}_survey_form.xlsx`;
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.send(buffer);
        } catch (error) {
            res.status(500).json({ error: 'Excel export failed' });
        }
    });
});

// 11. GET /api/export/excel-all - Export ALL forms to Excel
app.get('/api/export/excel-all', isAuthenticated, async (req, res) => {
    db.all('SELECT * FROM survey_responses ORDER BY created_at DESC', async (err, rows) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }

        try {
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('All Survey Forms');

            // Define columns
            worksheet.columns = [
                { header: 'ID', key: 'id', width: 10 },
                { header: 'Name', key: 'name', width: 20 },
                { header: 'Email', key: 'email', width: 25 },
                { header: 'Mobile', key: 'mobile', width: 15 },
                { header: 'Telephone', key: 'telephone', width: 15 },
                { header: 'Date of Birth', key: 'dob', width: 15 },
                { header: 'Resident Status', key: 'resident_status', width: 15 },
                { header: 'Contact Address', key: 'contact_address', width: 30 },
                { header: 'Contact City', key: 'contact_city', width: 15 },
                { header: 'Contact Pin', key: 'contact_pincode', width: 12 },
                { header: 'Contact State', key: 'contact_state', width: 15 },
                { header: 'Contact Country', key: 'contact_country', width: 15 },
                { header: 'Permanent Address', key: 'permanent_address', width: 30 },
                { header: 'Permanent City', key: 'permanent_city', width: 15 },
                { header: 'Permanent Pin', key: 'permanent_pincode', width: 12 },
                { header: 'Permanent State', key: 'permanent_state', width: 15 },
                { header: 'Permanent Country', key: 'permanent_country', width: 15 },
                { header: 'PAN', key: 'pan', width: 15 },
                { header: 'Aadhaar', key: 'aadhaar', width: 15 },
                { header: 'Passport', key: 'passport', width: 15 },
                { header: 'Other Proof', key: 'other_proof', width: 15 },
                { header: 'KYC Attached', key: 'kyc_attached', width: 12 },
                { header: 'Photo Attached', key: 'photo_attached', width: 12 },
                { header: 'Profession', key: 'profession', width: 20 },
                { header: 'Company Name', key: 'company_name', width: 25 },
                { header: 'Work Location', key: 'work_location', width: 20 },
                { header: 'Purchase Purpose', key: 'purchase_purpose', width: 18 },
                { header: 'Typology Selection', key: 'typology_selection', width: 25 },
                { header: 'Unit Preference', key: 'unit_preference', width: 20 },
                { header: 'Floor Band', key: 'floor_band', width: 15 },
                { header: 'Submitted At', key: 'created_at', width: 20 }
            ];

            // Style header row
            worksheet.getRow(1).font = { bold: true };
            worksheet.getRow(1).fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF4CAF50' }
            };

            // Add data
            rows.forEach(row => {
                worksheet.addRow(row);
            });

            // Generate buffer
            const buffer = await workbook.xlsx.writeBuffer();
            const filename = `All_Survey_Forms_${new Date().toISOString().split('T')[0]}.xlsx`;
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.send(buffer);
        } catch (error) {
            res.status(500).json({ error: 'Excel export failed' });
        }
    });
});

// Function to generate PDF HTML matching exact format
function generatePDFHTML(data) {
    // Helper function to escape HTML
    const escapeHtml = (text) => {
        if (!text) return '';
        return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    };
    
    // Helper to format checkbox/radio display
    const formatCheckbox = (value, checkedValue) => {
        return value === checkedValue ? '☑' : '☐';
    };
    
    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Customer Market Survey Form</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: Arial, sans-serif;
            background: #f0f0f0;
            padding: 10px;
        }
        /* Perfect A4 Page Setup */
        .page {
            width: 210mm;
            min-height: 297mm;
            background: white;
            margin: 0 auto 10mm;
            padding: 12mm 15mm;
            box-shadow: 0 0 10px rgba(0,0,0,0.1);
            position: relative;
            page-break-after: always;
        }
        .page:last-child {
            page-break-after: auto;
        }
        /* Header Formatting */
        .form-header {
            text-align: center;
            border: 2px solid #000;
            padding: 8px;
            margin-bottom: 6mm;
        }
        .form-title {
            font-size: 18px;
            font-weight: bold;
            letter-spacing: 1px;
            margin-bottom: 4px;
        }
        .form-subtitle {
            font-size: 11px;
            font-style: italic;
            line-height: 1.4;
        }
        /* Table Styles - CRITICAL FORMATTING */
        table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 4mm;
            font-size: 11px;
        }
        /* FIXED: Proper border styling */
        table, th, td {
            border: 1.5px solid #000;
        }
        th, td {
            padding: 3mm 2mm;
            text-align: left;
            vertical-align: top;
        }
        th {
            background-color: #e8e8e8;
            font-weight: bold;
        }
        /* Label Styling */
        .label {
            font-weight: bold;
            font-size: 10px;
        }
        /* Section Headers */
        .section-title {
            font-weight: bold;
            font-size: 12px;
            margin: 4mm 0 2mm 0;
            padding: 2mm;
            background: #f5f5f5;
            border-left: 4px solid #000;
        }
        /* Column Width Control */
        .w-15 { width: 15%; }
        .w-20 { width: 20%; }
        .w-25 { width: 25%; }
        .w-30 { width: 30%; }
        .w-35 { width: 35%; }
        .w-40 { width: 40%; }
        .w-50 { width: 50%; }
        .w-70 { width: 70%; }
        /* Text Alignment */
        .center { text-align: center; }
        .right { text-align: right; }
        /* Notes Section */
        .notes {
            font-size: 9px;
            font-style: italic;
            margin: 3mm 0;
            padding: 3mm;
            background: #f9f9f9;
            border: 1px dashed #999;
        }
        /* Inline Field Layout */
        .inline-fields {
            display: flex;
            gap: 10mm;
            margin: 3mm 0;
        }
        .field-group {
            flex: 1;
        }
        .field-group label {
            font-weight: bold;
            margin-right: 5px;
            font-size: 10px;
        }
        /* Checkbox/Radio Display */
        .checkbox-group {
            display: flex;
            gap: 15px;
            flex-wrap: wrap;
            align-items: center;
        }
        .checkbox-item {
            display: flex;
            align-items: center;
            gap: 5px;
        }
        /* Footer */
        .footer {
            margin-top: 15px;
            text-align: right;
            font-size: 9px;
            border-top: 1px solid #999;
            padding-top: 5px;
        }
        /* CRITICAL: Print Fixes */
        @media print {
            body {
                background: white;
            }
            .page {
                width: 210mm;
                height: 297mm;
                margin: 0;
                padding: 15mm;
                box-shadow: none;
                page-break-after: always;
            }
            .page:last-child {
                page-break-after: auto;
            }
            /* Force borders in print */
            table, th, td {
                border: 1px solid #000 !important;
            }
            /* Remove backgrounds for print */
            th {
                background-color: #f0f0f0 !important;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
        }
    </style>
</head>
<body>
    <!-- PAGE 1 -->
    <div class="page" id="page1">
        <div class="form-header">
            <div class="form-title">CUSTOMER MARKET SURVEY FORM</div>
            <div class="form-subtitle">Market survey to understand customer pain-points and preferences for upcoming projects</div>
        </div>

        <!-- Personal Information -->
        <table>
            <tr>
                <td class="label w-20">Name</td>
                <td colspan="3">${escapeHtml(data.name || '')}</td>
            </tr>
            <tr>
                <td class="label">Email Address</td>
                <td colspan="3">${escapeHtml(data.email || '')}</td>
            </tr>
            <tr>
                <td class="label">Mobile Number</td>
                <td class="w-30">${escapeHtml(data.mobile || '')}</td>
                <td class="label w-20">Telephone</td>
                <td class="w-30">${escapeHtml(data.telephone || '')}</td>
            </tr>
            <tr>
                <td class="label">Date of Birth</td>
                <td colspan="3">${escapeHtml(data.dob || '')}</td>
            </tr>
        </table>

        <!-- Address Section -->
        <table>
            <tr>
                <td colspan="4" class="label">
                    Resident Status (Indian/NRI)
                    <div class="checkbox-group" style="margin-top: 5px;">
                        <span class="checkbox-item">
                            ${formatCheckbox(data.resident_status, 'Indian')} Indian
                        </span>
                        <span class="checkbox-item">
                            ${formatCheckbox(data.resident_status, 'NRI')} NRI
                        </span>
                    </div>
                </td>
            </tr>
            <tr>
                <td colspan="4" class="label">Contact Address</td>
            </tr>
            <tr>
                <td colspan="4">${escapeHtml(data.contact_address || '')}</td>
            </tr>
            <tr>
                <td class="label w-20">City</td>
                <td class="w-30">${escapeHtml(data.contact_city || '')}</td>
                <td class="label w-20">Pin Code</td>
                <td class="w-30">${escapeHtml(data.contact_pincode || '')}</td>
            </tr>
            <tr>
                <td class="label">State</td>
                <td>${escapeHtml(data.contact_state || '')}</td>
                <td class="label">Country</td>
                <td>${escapeHtml(data.contact_country || '')}</td>
            </tr>
            <tr>
                <td colspan="4" class="label">Permanent Address</td>
            </tr>
            <tr>
                <td colspan="4">${escapeHtml(data.permanent_address || '')}</td>
            </tr>
            <tr>
                <td class="label">City</td>
                <td>${escapeHtml(data.permanent_city || '')}</td>
                <td class="label">Pin Code</td>
                <td>${escapeHtml(data.permanent_pincode || '')}</td>
            </tr>
            <tr>
                <td class="label">State</td>
                <td>${escapeHtml(data.permanent_state || '')}</td>
                <td class="label">Country</td>
                <td>${escapeHtml(data.permanent_country || '')}</td>
            </tr>
        </table>

        <!-- KYC Details -->
        <table>
            <thead>
                <tr>
                    <th colspan="2" class="center">KYC details</th>
                    <th class="center">KYC Details Attached (Yes/No)</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td class="label w-30">PAN Number</td>
                    <td class="w-40">${escapeHtml(data.pan || '')}</td>
                    <td rowspan="5" class="center" style="vertical-align: middle;">
                        <div class="checkbox-group" style="flex-direction: column; gap: 10px;">
                            <span class="checkbox-item">
                                ${formatCheckbox(data.kyc_attached, 'Yes')} Yes
                            </span>
                            <span class="checkbox-item">
                                ${formatCheckbox(data.kyc_attached, 'No')} No
                            </span>
                        </div>
                    </td>
                </tr>
                <tr>
                    <td class="label">Aadhaar Number</td>
                    <td>${escapeHtml(data.aadhaar || '')}</td>
                </tr>
                <tr>
                    <td class="label">Passport Number<br><span style="font-size: 9px; font-weight: normal;">(if NRI Citizen)</span></td>
                    <td>${escapeHtml(data.passport || '')}</td>
                </tr>
                <tr>
                    <td class="label">Any Other<br>Address Proof</td>
                    <td>${escapeHtml(data.other_proof || '')}</td>
                </tr>
                <tr>
                    <td class="label">Photograph Attached</td>
                    <td>
                        <div class="checkbox-group">
                            <span class="checkbox-item">
                                ${formatCheckbox(data.photo_attached, 'Yes')} Yes
                            </span>
                            <span class="checkbox-item">
                                ${formatCheckbox(data.photo_attached, 'No')} No
                            </span>
                        </div>
                    </td>
                </tr>
            </tbody>
        </table>

        <!-- Professional Details -->
        <div class="section-title">Professional Details (Please tick the relevant one)</div>
        <table>
            <tr>
                <td class="center w-20">
                    <span class="checkbox-item">
                        ${formatCheckbox(data.profession, 'Service')} Service
                    </span>
                </td>
                <td class="center w-20">
                    <span class="checkbox-item">
                        ${formatCheckbox(data.profession, 'Business')} Business
                    </span>
                </td>
                <td class="center w-20">
                    <span class="checkbox-item">
                        ${formatCheckbox(data.profession, 'Doctor')} Doctor
                    </span>
                </td>
                <td class="center w-20">
                    <span class="checkbox-item">
                        ${formatCheckbox(data.profession, 'Consultant')} Consultant
                    </span>
                </td>
                <td class="center w-20">
                    <span class="checkbox-item">
                        ${formatCheckbox(data.profession, 'Engineer/Lawyer')} Engineer/Lawyer
                    </span>
                </td>
            </tr>
        </table>
        <div class="inline-fields">
            <div class="field-group">
                <label>Company Name</label>
                <span>${escapeHtml(data.company_name || '')}</span>
            </div>
            <div class="field-group">
                <label>Work Location</label>
                <span>${escapeHtml(data.work_location || '')}</span>
            </div>
        </div>

        <!-- Purchase Purpose -->
        <div class="section-title">What would be your purpose of purchase?</div>
        <table>
            <tr>
                <td class="center w-50">
                    <span class="checkbox-item">
                        ${formatCheckbox(data.purchase_purpose, 'End Use')} End Use
                    </span>
                </td>
                <td class="center w-50">
                    <span class="checkbox-item">
                        ${formatCheckbox(data.purchase_purpose, 'Investment')} Investment
                    </span>
                </td>
            </tr>
        </table>
    </div>

    <!-- PAGE 2 -->
    <div class="page" id="page2">
        <div class="form-header">
            <div class="form-title">CUSTOMER MARKET SURVEY FORM (Page 2)</div>
        </div>

        <!-- Typology Selection -->
        <div class="section-title">Selected Typology</div>
        <table>
            <tr>
                <td class="label w-30">Preferred Typology</td>
                <td class="w-70">${escapeHtml(data.typology_selection || 'Not specified')}</td>
            </tr>
        </table>

        <div class="notes">
            <strong>*Terms and Conditions of the Survey-</strong><br>
            - The prices considered above would be excluding GST, Advance Maintenance, Sinking Funds and Stamp Duty charges.<br>
            - The above prices might vary based on the series chosen.
        </div>

        <!-- Unit Preference -->
        <div class="section-title">What would be your preference?</div>
        <table>
            <thead>
                <tr>
                    <th class="center w-50">Unit Preference</th>
                    <th class="center w-50">Floor Band</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>${escapeHtml(data.unit_preference || '')}</td>
                    <td>${escapeHtml(data.floor_band || '')}</td>
                </tr>
            </tbody>
        </table>

        <div class="footer">
            <strong>Form ID:</strong> ${data.id || ''}<br>
            <strong>Submitted on:</strong> ${data.created_at ? new Date(data.created_at).toLocaleString('en-IN', { 
                day: '2-digit', 
                month: 'short', 
                year: 'numeric', 
                hour: '2-digit', 
                minute: '2-digit',
                hour12: true 
            }) : 'Not available'}
        </div>
    </div>
</body>
</html>`;
}

// Start server
app.listen(PORT, () => {
    // Server started silently
});

// Graceful shutdown
process.on('SIGINT', () => {
    db.close(() => {
        process.exit(0);
    });
});

