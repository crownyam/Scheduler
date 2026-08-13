const express = require('express');
const cors = require('cors');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const {
    generateRoster,
    EMPLOYEES,
    isWeekend,
    isHoliday,
    getWeekdayName
} = require('./scheduler');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

const DEFAULT_INPUT_PATH = "C:\\Users\\limchae1\\OneDrive - Airport Logistics\\Desktop\\2026 PLC Shift Roster_20260806.xlsx";
const DEFAULT_OUTPUT_PATH = "C:\\Users\\limchae1\\OneDrive - Airport Logistics\\Desktop\\2026 PLC Shift Roster_Generated.xlsx";

async function readSingleSheet(sheet, year) {
    const monthsData = [];
    const getMonthHeaderInfo = (cell) => {
        if (!cell || !cell.value) return null;
        if (cell.value instanceof Date) {
            const d = cell.value;
            const month = d.getMonth() + 1;
            const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const name = `${monthNames[month - 1]}-${String(year).slice(-2)}`;
            return { name, monthIndex: month };
        }
        const txt = cell.text ? cell.text.trim() : "";
        const match = txt.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d+)/);
        if (match) {
            return { name: `${match[1]}-${String(year).slice(-2)}`, monthIndex: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(match[1]) + 1 };
        }
        return null;
    };
    
    let currentMonth = null;
    for (let c = 54; c <= 696; c++) {
        const headerInfo = getMonthHeaderInfo(sheet.getCell(2, c));
        if (headerInfo) {
            if (currentMonth) {
                currentMonth.endCol = c - 1;
                monthsData.push(currentMonth);
            }
            currentMonth = { name: headerInfo.name, monthIndex: headerInfo.monthIndex, startCol: c, dateCols: [] };
        }
    }
    if (currentMonth) {
        currentMonth.endCol = 696;
        monthsData.push(currentMonth);
    }
    
    const dateColumnsInfo = [];
    monthsData.forEach(m => {
        for (let c = m.startCol; c <= m.endCol; c++) {
            const cell = sheet.getCell(4, c);
            const dateNumVal = cell.value;
            let dateNum = null;
            
            if (typeof dateNumVal === 'number' && dateNumVal >= 1 && dateNumVal <= 31) {
                dateNum = dateNumVal;
            } else if (typeof dateNumVal === 'object' && dateNumVal !== null && dateNumVal.result) {
                const res = Number(dateNumVal.result);
                if (res >= 1 && res <= 31) dateNum = res;
            } else if (cell.type !== 0 && cell.type !== 1) {
                try {
                    const textNum = Number(cell.text);
                    if (!isNaN(textNum) && textNum >= 1 && textNum <= 31) {
                        dateNum = textNum;
                    }
                } catch (e) {}
            }
            
            if (dateNum !== null) {
                const dateStr = `${year}-${String(m.monthIndex).padStart(2, '0')}-${String(dateNum).padStart(2, '0')}`;
                m.dateCols.push({ col: c, dateStr });
                dateColumnsInfo.push({
                    col: c,
                    dateStr,
                    isHoliday: isHoliday(dateStr),
                    isWeekend: isWeekend(dateStr),
                    weekday: getWeekdayName(dateStr),
                    monthIndex: m.monthIndex
                });
            }
        }
    });
    
    const getCellText = (r, c) => {
        const cell = sheet.getCell(r, c);
        if (cell.type !== 0 && cell.type !== 1) {
            try { return cell.text ? cell.text.trim() : ""; } catch (e) {}
        }
        return "";
    };

    const actualDayNames = [5, 7, 9].map(r => getCellText(r, 1) || `Day Worker ${r}`);
    const actualSiteNames = [16, 18].map(r => getCellText(r, 1) || `Site Worker ${r}`);
    const actualShiftANames = [23, 25, 27, 44].map(r => getCellText(r, 1) || `Shift A ${r}`);
    const actualShiftBNames = [30, 32, 34, 46].map(r => getCellText(r, 1) || `Shift B ${r}`);
    const actualShiftCNames = [37, 39, 41, 48].map(r => getCellText(r, 1) || `Shift C ${r}`);

    const allEmployeeNames = [
        ...actualDayNames,
        ...actualSiteNames,
        ...actualShiftANames,
        ...actualShiftBNames,
        ...actualShiftCNames
    ];
    
    const employeeConfigs = {};
    const rowMap = {
        [actualDayNames[0]]: 5, [actualDayNames[1]]: 7, [actualDayNames[2]]: 9,
        [actualSiteNames[0]]: 16, [actualSiteNames[1]]: 18,
        [actualShiftANames[0]]: 23, [actualShiftANames[1]]: 25, [actualShiftANames[2]]: 27, [actualShiftANames[3]]: 44,
        [actualShiftBNames[0]]: 30, [actualShiftBNames[1]]: 32, [actualShiftBNames[2]]: 34, [actualShiftBNames[3]]: 46,
        [actualShiftCNames[0]]: 37, [actualShiftCNames[1]]: 39, [actualShiftCNames[2]]: 41, [actualShiftCNames[3]]: 48
    };
    allEmployeeNames.forEach(name => {
        employeeConfigs[name] = { row: rowMap[name] };
    });

    const employeeGroups = {
        dayWorkers: [
            { name: actualDayNames[0], row: 5 },
            { name: actualDayNames[1], row: 7 },
            { name: actualDayNames[2], row: 9 }
        ],
        siteWorkers: [
            { name: actualSiteNames[0], row: 16 },
            { name: actualSiteNames[1], row: 18 }
        ],
        shiftWorkers: {
            'A': [
                { name: actualShiftANames[0], row: 23 },
                { name: actualShiftANames[1], row: 25 },
                { name: actualShiftANames[2], row: 27 },
                { name: actualShiftANames[3], row: 44 }
            ],
            'B': [
                { name: actualShiftBNames[0], row: 30 },
                { name: actualShiftBNames[1], row: 32 },
                { name: actualShiftBNames[2], row: 34 },
                { name: actualShiftBNames[3], row: 46 }
            ],
            'C': [
                { name: actualShiftCNames[0], row: 37 },
                { name: actualShiftCNames[1], row: 39 },
                { name: actualShiftCNames[2], row: 41 },
                { name: actualShiftCNames[3], row: 48 }
            ]
        }
    };
    
    const rosterData = {};
    const notesData = {};
    allEmployeeNames.forEach(name => {
        rosterData[name] = {};
        notesData[name] = {};
    });
    
    dateColumnsInfo.forEach(info => {
        allEmployeeNames.forEach(name => {
            const config = employeeConfigs[name];
            if (config && config.row) {
                const val = getCellText(config.row, info.col);
                const noteVal = getCellText(config.row + 1, info.col);
                rosterData[name][info.dateStr] = val;
                notesData[name][info.dateStr] = noteVal;
            }
        });
    });
    
    return {
        months: monthsData,
        dateInfo: dateColumnsInfo,
        roster: rosterData,
        notes: notesData,
        employees: allEmployeeNames,
        employeeGroups
    };
}

// Helper: Read roster cells from workbook
async function readRosterFromExcel(filePath) {
    if (!fs.existsSync(filePath)) {
        throw new Error(`File not found: ${filePath}`);
    }
    
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    
    const sheet2026 = workbook.getWorksheet('2026 Roster');
    const sheet2027 = workbook.getWorksheet('2027 Roster');
    
    if (!sheet2026) {
        throw new Error("Sheet '2026 Roster' not found in the workbook.");
    }
    
    const data2026 = await readSingleSheet(sheet2026, 2026);
    
    if (!sheet2027) {
        return data2026;
    }
    
    const data2027 = await readSingleSheet(sheet2027, 2027);
    
    // Combine 2026 and 2027 date ranges and shift data
    const combinedDateInfo = [ ...data2026.dateInfo, ...data2027.dateInfo ];
    
    const combinedRoster = {};
    const combinedNotes = {};
    data2026.employees.forEach(name => {
        combinedRoster[name] = { ...data2026.roster[name], ...data2027.roster[name] };
        combinedNotes[name] = { ...data2026.notes[name], ...data2027.notes[name] };
    });
    
    return {
        months: data2026.months,
        dateInfo: combinedDateInfo,
        roster: combinedRoster,
        notes: combinedNotes,
        employees: data2026.employees,
        employeeGroups: data2026.employeeGroups
    };
}

// Serve schedule info
app.get('/api/roster-info', async (req, res) => {
    try {
        const filePath = req.query.filePath || DEFAULT_INPUT_PATH;
        
        let fileToLoad = filePath;
        if (filePath === DEFAULT_INPUT_PATH && fs.existsSync(DEFAULT_OUTPUT_PATH)) {
            fileToLoad = DEFAULT_OUTPUT_PATH;
        }
        
        const data = await readRosterFromExcel(fileToLoad);
        res.json({
            success: true,
            filePath: fileToLoad,
            ...data
        });
    } catch (error) {
        console.error("Error reading roster info:", error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Run scheduling algorithm
app.post('/api/generate-roster', async (req, res) => {
    try {
        const inputPath = req.body.inputPath || DEFAULT_INPUT_PATH;
        const outputPath = req.body.outputPath || DEFAULT_OUTPUT_PATH;
        
        console.log(`Generating roster from ${inputPath} to ${outputPath}...`);
        await generateRoster(inputPath, outputPath);
        
        const data = await readRosterFromExcel(outputPath);
        
        res.json({
            success: true,
            message: "Roster generated and saved successfully!",
            filePath: outputPath,
            ...data
        });
    } catch (error) {
        console.error("Error generating roster:", error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Save manual edits from UI back to the Excel file
app.post('/api/save-roster', async (req, res) => {
    try {
        const filePath = req.body.filePath || DEFAULT_OUTPUT_PATH;
        const { roster, notes, employeeGroups } = req.body;
        
        if (!fs.existsSync(filePath)) {
            throw new Error(`File not found: ${filePath}`);
        }
        
        console.log(`Saving manual edits back to: ${filePath}`);
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(filePath);
        
        const sheet2026 = workbook.getWorksheet('2026 Roster');
        const sheet2027 = workbook.getWorksheet('2027 Roster');
        
        // Write employee names from employeeGroups if provided
        if (employeeGroups) {
            const writeName = (r, name) => {
                if (sheet2026) sheet2026.getCell(r, 1).value = name;
                if (sheet2027) sheet2027.getCell(r, 1).value = name;
            };
            
            employeeGroups.dayWorkers.forEach(e => writeName(e.row, e.name));
            employeeGroups.siteWorkers.forEach(e => writeName(e.row, e.name));
            Object.keys(employeeGroups.shiftWorkers).forEach(team => {
                employeeGroups.shiftWorkers[team].forEach(e => writeName(e.row, e.name));
            });
        }
        
        const rosterInfo = await readRosterFromExcel(filePath);
        const dateToCol = {};
        rosterInfo.dateInfo.forEach(info => {
            dateToCol[info.dateStr] = info.col;
        });
        
        const employeeConfigs2026 = {};
        const employeeConfigs2027 = {};
        
        for (let r = 1; r <= 57; r++) {
            if (sheet2026) {
                const name = sheet2026.getCell(r, 1).text ? sheet2026.getCell(r, 1).text.trim() : "";
                if (name) employeeConfigs2026[name] = { row: r };
            }
            if (sheet2027) {
                const name = sheet2027.getCell(r, 1).text ? sheet2027.getCell(r, 1).text.trim() : "";
                if (name) employeeConfigs2027[name] = { row: r };
            }
        }
        
        Object.keys(roster).forEach(name => {
            const empRoster = roster[name];
            Object.keys(empRoster).forEach(dateStr => {
                const colIdx = dateToCol[dateStr];
                if (!colIdx) return;
                
                const val = empRoster[dateStr];
                const year = dateStr.split('-')[0];
                
                if (year === '2026' && sheet2026 && employeeConfigs2026[name]) {
                    const r = employeeConfigs2026[name].row;
                    sheet2026.getCell(r, colIdx).value = val;
                    if (notes && notes[name] && notes[name][dateStr] !== undefined) {
                        sheet2026.getCell(r + 1, colIdx).value = notes[name][dateStr];
                    }
                } else if (year === '2027' && sheet2027 && employeeConfigs2027[name]) {
                    const r = employeeConfigs2027[name].row;
                    sheet2027.getCell(r, colIdx).value = val;
                    if (notes && notes[name] && notes[name][dateStr] !== undefined) {
                        sheet2027.getCell(r + 1, colIdx).value = notes[name][dateStr];
                    }
                }
            });
        });
        
        await workbook.xlsx.writeFile(filePath);
        console.log("Manual edits saved successfully!");
        res.json({ success: true, message: "Manual changes saved back to Excel successfully!" });
    } catch (error) {
        console.error("Error saving manual edits:", error);
        res.status(500).json({ success: false, message: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server is running locally on http://localhost:${PORT}`);
});
