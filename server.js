const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const fs = require('fs');
const csvParser = require('csv-parser');
const path = require('path');
const multer = require('multer');
const upload = multer({ dest: 'uploads/' });

const app = express();
const PORT = process.env.PORT || 8000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '.')));

// Initialize SQLite database
const db = new sqlite3.Database(path.join(__dirname, 'riskapp.db'));

// Create risks table
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS risks (
        id TEXT PRIMARY KEY,
        process TEXT,
        title TEXT,
        implication TEXT,
        owner TEXT,
        likelihood TEXT,
        likelihoodVal INTEGER,
        impact TEXT,
        impactVal INTEGER,
        inherentScore REAL,
        residualScore REAL,
        status TEXT,
        rating TEXT
    )`);
});

// Function to load initial CSV data into database
const loadInitialData = () => {
    const csvPath = path.join(__dirname, 'riskdata.csv');
    
    if (!fs.existsSync(csvPath)) {
        console.log('CSV file not found');
        return;
    }

    console.log('Checking if database needs initial data...');
    // Check if database is empty
    db.get('SELECT COUNT(*) as count FROM risks', (err, row) => {
        if (err) {
            console.error('Error checking database:', err);
            return;
        }

        console.log('Current number of risks in database:', row.count);
        
        if (row.count === 0) {
            console.log('Loading initial data from CSV...');
            const results = [];
            fs.createReadStream(csvPath)
                .pipe(csvParser({ headers: false }))
                .on('data', (data) => {
                    results.push(data);
                })
                .on('end', () => {
                    console.log('CSV parsing complete, processing', results.length, 'lines');
                    processCSVData(results);
                })
                .on('error', (error) => {
                    console.error('Error reading CSV file:', error);
                });
        }
    });
};

const processCSVData = (rawData) => {
    const HEADER_ROW_INDEX = 6;
    const DATA_START_INDEX = 7;

    if (rawData.length < DATA_START_INDEX) {
        console.log('Insufficient data in CSV');
        return;
    }

    const cleanRisks = rawData.slice(DATA_START_INDEX).map(row => {
        if (!row[0]) return null;

        const inherent = parseFloat(row[12]) || 0;
        const residual = parseFloat(row[17]) || 0;

        return {
            id: row[0],
            process: row[1],
            title: row[2],
            implication: row[3],
            owner: row[4],
            likelihood: row[8],
            likelihoodVal: parseInt(row[9]) || 0,
            impact: row[10],
            impactVal: parseInt(row[11]) || 0,
            inherentScore: inherent,
            residualScore: residual,
            status: "Open",
            rating: calculateRating(residual)
        };
    }).filter(item => item !== null);

    const stmt = db.prepare(`
        INSERT OR IGNORE INTO risks (
            id, process, title, implication, owner, likelihood, likelihoodVal,
            impact, impactVal, inherentScore, residualScore, status, rating
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    cleanRisks.forEach(risk => {
        stmt.run([
            risk.id, risk.process, risk.title, risk.implication, risk.owner,
            risk.likelihood, risk.likelihoodVal, risk.impact, risk.impactVal,
            risk.inherentScore, risk.residualScore, risk.status, risk.rating
        ]);
    });

    stmt.finalize();
    console.log(`Loaded ${cleanRisks.length} risks from CSV`);
};

const calculateRating = (score) => {
    if (score >= 15) return 'Critical';
    if (score >= 10) return 'High';
    if (score >= 6) return 'Medium';
    return 'Low';
};

// API Routes

// Get all risks
app.get('/api/risks', (req, res) => {
    db.all('SELECT * FROM risks', (err, rows) => {
        if (err) {
            console.error('Error getting risks:', err);
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Get single risk
app.get('/api/risks/:id', (req, res) => {
    const { id } = req.params;
    db.get('SELECT * FROM risks WHERE id = ?', [id], (err, row) => {
        if (err) {
            console.error('Error getting risk:', err);
            res.status(500).json({ error: err.message });
        } else if (!row) {
            res.status(404).json({ error: 'Risk not found' });
        } else {
            res.json(row);
        }
    });
});

// Add new risk
app.post('/api/risks', (req, res) => {
    const {
        id, process, title, implication, owner, likelihood, likelihoodVal,
        impact, impactVal, inherentScore, residualScore, status
    } = req.body;

    const rating = calculateRating(residualScore || 0);

    db.run(
        `INSERT INTO risks (
            id, process, title, implication, owner, likelihood, likelihoodVal,
            impact, impactVal, inherentScore, residualScore, status, rating
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            id, process, title, implication, owner, likelihood, likelihoodVal,
            impact, impactVal, inherentScore, residualScore, status, rating
        ],
        function(err) {
            if (err) {
                console.error('Error adding risk:', err);
                res.status(500).json({ error: err.message });
            } else {
                res.json({ id, message: 'Risk added successfully' });
            }
        }
    );
});

// Update risk
app.put('/api/risks/:id', (req, res) => {
    const { id } = req.params;
    const {
        process, title, implication, owner, likelihood, likelihoodVal,
        impact, impactVal, inherentScore, residualScore, status
    } = req.body;

    const rating = calculateRating(residualScore || 0);

    db.run(
        `UPDATE risks SET
            process = ?, title = ?, implication = ?, owner = ?, likelihood = ?,
            likelihoodVal = ?, impact = ?, impactVal = ?, inherentScore = ?,
            residualScore = ?, status = ?, rating = ?
        WHERE id = ?`,
        [
            process, title, implication, owner, likelihood, likelihoodVal,
            impact, impactVal, inherentScore, residualScore, status, rating, id
        ],
        function(err) {
            if (err) {
                console.error('Error updating risk:', err);
                res.status(500).json({ error: err.message });
            } else if (this.changes === 0) {
                res.status(404).json({ error: 'Risk not found' });
            } else {
                res.json({ id, message: 'Risk updated successfully' });
            }
        }
    );
});

// Delete risk
app.delete('/api/risks/:id', (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM risks WHERE id = ?', [id], function(err) {
        if (err) {
            console.error('Error deleting risk:', err);
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'Risk not found' });
        } else {
            res.json({ id, message: 'Risk deleted successfully' });
        }
    });
});

// Delete all risks
app.delete('/api/risks', (req, res) => {
    db.run('DELETE FROM risks', function(err) {
        if (err) {
            console.error('Error deleting all risks:', err);
            res.status(500).json({ error: err.message });
        } else {
            res.json({ message: `Deleted ${this.changes} risks` });
        }
    });
});

// CSV Upload API
app.post('/api/import-csv', upload.single('csvFile'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'CSV file is required' });
    }

    try {
        const results = [];
        fs.createReadStream(req.file.path)
            .pipe(csvParser({ headers: false }))
            .on('data', (data) => {
                results.push(data);
            })
            .on('end', () => {
                // Clean up uploaded file
                fs.unlinkSync(req.file.path);

                // Process CSV data
                const HEADER_ROW_INDEX = 6;
                const DATA_START_INDEX = 7;

                if (results.length < DATA_START_INDEX) {
                    return res.status(400).json({ error: 'Insufficient data in CSV' });
                }

                const cleanRisks = results.slice(DATA_START_INDEX).map(row => {
                    if (!row[0]) return null;

                    const inherent = parseFloat(row[12]) || 0;
                    const residual = parseFloat(row[17]) || 0;

                    return {
                        id: row[0],
                        process: row[1],
                        title: row[2],
                        implication: row[3],
                        owner: row[4],
                        likelihood: row[8],
                        likelihoodVal: parseInt(row[9]) || 0,
                        impact: row[10],
                        impactVal: parseInt(row[11]) || 0,
                        inherentScore: inherent,
                        residualScore: residual,
                        status: "Open",
                        rating: calculateRating(residual)
                    };
                }).filter(item => item !== null);

                // Insert new risks without clearing existing data
                const stmt = db.prepare(`
                    INSERT OR IGNORE INTO risks (
                        id, process, title, implication, owner, likelihood, likelihoodVal,
                        impact, impactVal, inherentScore, residualScore, status, rating
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `);

                cleanRisks.forEach(risk => {
                    stmt.run([
                        risk.id, risk.process, risk.title, risk.implication, risk.owner,
                        risk.likelihood, risk.likelihoodVal, risk.impact, risk.impactVal,
                        risk.inherentScore, risk.residualScore, risk.status, risk.rating
                    ]);
                });

                stmt.finalize();
                console.log(`Imported ${cleanRisks.length} risks from CSV`);
                res.json({ message: `Successfully imported ${cleanRisks.length} risks` });
            });

    } catch (error) {
        console.error('Error importing CSV:', error);
        // Clean up uploaded file if exists
        if (req.file) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: error.message });
    }
});

// Serve index.html as default
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Initialize server
app.listen(PORT, () => {
    console.log(`Risk Assessment Application server running on port ${PORT}`);
    loadInitialData();
});
