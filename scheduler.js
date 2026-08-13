const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

// 2026 South Korea Public Holidays
const HOLIDAYS_2026 = new Set([
    '2026-01-01', // 신정
    '2026-02-16', // 설날 연휴
    '2026-02-17', // 설날
    '2026-02-18', // 설날 연휴
    '2026-03-01', // 삼일절
    '2026-03-02', // 대체공휴일 (삼일절)
    '2026-05-05', // 어린이날
    '2026-05-24', // 부처님오신날
    '2026-05-25', // 대체공휴일 (부처님오신날)
    '2026-06-06', // 현충일
    '2026-08-15', // 광복절
    '2026-08-17', // 대체공휴일 (광복절)
    '2026-09-24', // 추석 연휴
    '2026-09-25', // 추석
    '2026-09-26', // 추석 연휴
    '2026-10-03', // 개천절
    '2026-10-05', // 대체공휴일 (개천절)
    '2026-10-09', // 한글날
    '2026-12-25'  // 성탄절
]);

// Employee list and their configuration
const EMPLOYEES = {
    // Day workers (월~금 Day 근무만, 주말/공휴일 휴무)
    dayWorkers: [
        { name: 'Park, JinWon', row: 5 },
        { name: 'Lee, SangYong', row: 7 },
        { name: 'Jeon, HyunChul', row: 9 }
    ],
    // Site workers (5일 Day 근무, 2일 휴무. 매월 휴무일 1일 전진. 서로 겹치지 않음)
    siteWorkers: [
        { name: 'Jeong, SangHwa', row: 16 },
        { name: 'Lee, ChangHyun', row: 18 }
    ],
    // Shift workers (4인 1조 교대근무, 기본 패턴 Day, Day, Night, Night, Off, Off)
    shiftWorkers: {
        'A': [
            { name: 'Shin, JangSeop', row: 23 },
            { name: 'Lee, JinWoo', row: 25 },
            { name: 'Sin, MyungSub', row: 27 },
            { name: 'Kim, SeokGi', row: 44 }
        ],
        'B': [
            { name: 'Jeon, SeungJin', row: 30 },
            { name: 'Jung, ChangSung', row: 32 },
            { name: 'Kim, YongSin', row: 34 },
            { name: 'Lee, Joon Guen', row: 46 }
        ],
        'C': [
            { name: 'Lim, ChaeGyu', row: 37 },
            { name: 'Hwang, InSuk', row: 39 },
            { name: 'JiHo, Choi', row: 41 },
            { name: 'Shin, YeongSeok', row: 48 }
        ]
    }
};

// Map employees by name for quick lookup
const EMPLOYEE_MAP = {};
[...EMPLOYEES.dayWorkers, ...EMPLOYEES.siteWorkers].forEach(e => {
    EMPLOYEE_MAP[e.name] = e;
});
Object.keys(EMPLOYEES.shiftWorkers).forEach(team => {
    EMPLOYEES.shiftWorkers[team].forEach(e => {
        EMPLOYEE_MAP[e.name] = { ...e, team };
    });
});

// Helper: Calculate days between 2026-01-01 and date
function getDayIndex(dateStr) {
    const start = new Date('2026-01-01');
    const curr = new Date(dateStr);
    return Math.round((curr - start) / (1000 * 60 * 60 * 24));
}

// Helper: check if weekend
function isWeekend(dateStr) {
    const d = new Date(dateStr);
    return d.getDay() === 0 || d.getDay() === 6; // Sun or Sat
}

// Helper: check if Sunday
function isSunday(dateStr) {
    return getWeekdayName(dateStr) === 'Sun';
}

// Helper: check if Saturday
function isSaturday(dateStr) {
    return getWeekdayName(dateStr) === 'Sat';
}

// Helper: get weekday name (e.g. 'Mon')
function getWeekdayName(dateStr) {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const d = new Date(dateStr);
    return days[d.getDay()];
}

// Helper: copy row styles and formulas in exceljs
function copyRow(sheet, sourceRowNum, targetRowNum) {
    const sourceRow = sheet.getRow(sourceRowNum);
    const targetRow = sheet.getRow(targetRowNum);
    targetRow.height = sourceRow.height;
    
    sourceRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const targetCell = targetRow.getCell(colNumber);
        targetCell.style = JSON.parse(JSON.stringify(cell.style || {}));
        
        if (cell.value && cell.value.formula) {
            const formulaStr = cell.value.formula;
            const newFormula = formulaStr.replace(new RegExp(sourceRowNum, 'g'), targetRowNum);
            targetCell.value = { formula: newFormula };
        } else if (cell.value !== undefined && colNumber !== 1) {
            if (colNumber < 54) {
                targetCell.value = cell.value;
            } else {
                targetCell.value = null;
            }
        }
    });
    targetRow.commit();
}

// 2027 South Korea Public Holidays
const HOLIDAYS_2027 = new Set([
    '2027-01-01', // 신정
    '2027-02-06', // 설날 연휴
    '2027-02-07', // 설날
    '2027-02-08', // 설날 연휴
    '2027-02-09', // 대체공휴일 (설날)
    '2027-03-01', // 삼일절
    '2027-05-05', // 어린이날
    '2027-05-13', // 부처님오신날
    '2027-06-06', // 현충일
    '2027-08-15', // 광복절
    '2027-08-16', // 대체공휴일 (광복절)
    '2027-09-14', // 추석 연휴
    '2027-09-15', // 추석
    '2027-09-16', // 추석 연휴
    '2027-10-03', // 개천절
    '2027-10-04', // 대체공휴일 (개천절)
    '2027-10-09', // 한글날
    '2027-12-25'  // 성탄절
]);

const HOLIDAY_NAMES_2026 = {
    '2026-01-01': '신정', '2026-02-16': '설날 연휴', '2026-02-17': '설날', '2026-02-18': '설날 연휴',
    '2026-03-01': '삼일절', '2026-03-02': '대체공휴일 (삼일절)', '2026-05-05': '어린이날',
    '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일 (부처님오신날)', '2026-06-06': '현충일',
    '2026-08-15': '광복절', '2026-08-17': '대체공휴일 (광복절)', '2026-09-24': '추석 연휴',
    '2026-09-25': '추석', '2026-09-26': '추석 연휴', '2026-10-03': '개천절',
    '2026-10-05': '대체공휴일 (개천절)', '2026-10-09': '한글날', '2026-12-25': '성탄절'
};

const HOLIDAY_NAMES_2027 = {
    '2027-01-01': '신정', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴',
    '2027-02-09': '대체공휴일 (설날)', '2027-03-01': '삼일절', '2027-05-05': '어린이날',
    '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-08-15': '광복절',
    '2027-08-16': '대체공휴일 (광복절)', '2027-09-14': '추석 연휴', '2027-09-15': '추석',
    '2027-09-16': '추석 연휴', '2027-10-03': '개천절', '2027-10-04': '대체공휴일 (개천절)',
    '2027-10-09': '한글날', '2027-12-25': '성탄절'
};

function getSiteWorkerOffDays(name, monthIdx, year) {
    if (year === 2026) {
        if (name === 'Jeong, SangHwa') {
            const mapping = {
                1: ['Mon', 'Tue'], 2: ['Sun', 'Mon'], 3: ['Sat', 'Sun'], 4: ['Fri', 'Sat'],
                5: ['Thu', 'Fri'], 6: ['Wed', 'Thu'], 7: ['Tue', 'Wed'], 8: ['Mon', 'Tue'],
                9: ['Sun', 'Mon'], 10: ['Sat', 'Sun'], 11: ['Thu', 'Fri'], 12: ['Wed', 'Thu']
            };
            return mapping[monthIdx];
        } else {
            const mapping = {
                1: ['Fri', 'Sat'], 2: ['Thu', 'Fri'], 3: ['Wed', 'Thu'], 4: ['Tue', 'Wed'],
                5: ['Mon', 'Tue'], 6: ['Sun', 'Mon'], 7: ['Sat', 'Sun'], 8: ['Fri', 'Sat'],
                9: ['Thu', 'Fri'], 10: ['Wed', 'Thu'], 11: ['Tue', 'Wed'], 12: ['Mon', 'Tue']
            };
            return mapping[monthIdx];
        }
    } else {
        if (name === 'Jeong, SangHwa') {
            const mapping = {
                1: ['Tue', 'Wed'], 2: ['Mon', 'Tue'], 3: ['Sun', 'Mon'], 4: ['Sat', 'Sun'],
                5: ['Fri', 'Sat'], 6: ['Thu', 'Fri'], 7: ['Wed', 'Thu'], 8: ['Tue', 'Wed'],
                9: ['Mon', 'Tue'], 10: ['Sun', 'Mon'], 11: ['Thu', 'Fri'], 12: ['Wed', 'Thu']
            };
            return mapping[monthIdx];
        } else {
            const mapping = {
                1: ['Sun', 'Mon'], 2: ['Sat', 'Sun'], 3: ['Fri', 'Sat'], 4: ['Thu', 'Fri'],
                5: ['Wed', 'Thu'], 6: ['Tue', 'Wed'], 7: ['Mon', 'Tue'], 8: ['Sun', 'Mon'],
                9: ['Sat', 'Sun'], 10: ['Fri', 'Sat'], 11: ['Sat', 'Sun'], 12: ['Mon', 'Tue']
            };
            return mapping[monthIdx];
        }
    }
}


async function generateRoster(inputFilePath, outputFilePath) {
    console.log(`Loading workbook: ${inputFilePath}`);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(inputFilePath);
    
    let sheet2026 = workbook.getWorksheet('2026 Roster');
    let sheet2027 = workbook.getWorksheet('2027 Roster');
    
    if (!sheet2027 && sheet2026) {
        console.log("Duplicating '2026 Roster' to create '2027 Roster'...");
        sheet2027 = workbook.addWorksheet('2027 Roster');
        
        sheet2026.columns.forEach((col, idx) => {
            if (col.width) {
                sheet2027.getColumn(idx + 1).width = col.width;
            }
        });
        
        sheet2026.eachRow({ includeEmpty: true }, (row, rowNumber) => {
            const destRow = sheet2027.getRow(rowNumber);
            destRow.height = row.height;
            
            row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                const destCell = destRow.getCell(colNumber);
                const isCalendarCell = rowNumber >= 5 && rowNumber <= 50 && colNumber >= 54;
                if (isCalendarCell) {
                    destCell.value = null;
                } else {
                    destCell.value = cell.value;
                }
                destCell.style = JSON.parse(JSON.stringify(cell.style || {}));
            });
            destRow.commit();
        });
        
        if (sheet2026.model && sheet2026.model.merges) {
            sheet2026.model.merges.forEach(mergeRange => {
                sheet2027.mergeCells(mergeRange);
            });
        }
    }
    
    console.log("--- Generating 2026 Roster ---");
    const roster2026 = await generateRosterForYear(workbook, '2026 Roster', 2026);
    
    console.log("--- Generating 2027 Roster ---");
    await generateRosterForYear(workbook, '2027 Roster', 2027);
    
    console.log(`Saving updated workbook to: ${outputFilePath}`);
    await workbook.xlsx.writeFile(outputFilePath);
    console.log("Roster generated successfully!");
    return roster2026;
}

async function generateRosterForYear(workbook, sheetName, year) {
    const sheet = workbook.getWorksheet(sheetName);
    
    copyRow(sheet, 44, 46);
    copyRow(sheet, 44, 48);
    
    sheet.getCell(5, 1).value = 'Park, JinWon';
    sheet.getCell(7, 1).value = 'Lee, SangYong';
    sheet.getCell(9, 1).value = 'Jeon, HyunChul';
    
    sheet.getRow(11).hidden = true;
    sheet.getRow(12).hidden = true;
    sheet.getRow(13).hidden = true;
    sheet.getRow(14).hidden = true;
    
    sheet.getCell(16, 1).value = 'Jeong, SangHwa';
    sheet.getCell(18, 1).value = 'Lee, ChangHyun';
    
    sheet.getCell(23, 1).value = 'Shin, JangSeop';
    sheet.getCell(25, 1).value = 'Lee, JinWoo';
    sheet.getCell(27, 1).value = 'Sin, MyungSub';
    sheet.getCell(30, 1).value = 'Jeon, SeungJin';
    sheet.getCell(32, 1).value = 'Jung, ChangSung';
    sheet.getCell(34, 1).value = 'Kim, YongSin';
    sheet.getCell(37, 1).value = 'Lim, ChaeGyu';
    sheet.getCell(39, 1).value = 'Hwang, InSuk';
    sheet.getCell(41, 1).value = 'JiHo, Choi';
    sheet.getCell(44, 1).value = 'Kim, SeokGi';
    sheet.getCell(46, 1).value = 'Lee, Joon Guen';
    sheet.getCell(48, 1).value = 'Shin, YeongSeok';
    
    const monthsData = [];
    let currentMonth = null;
    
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
    
    for (let c = 54; c <= 696; c++) {
        const cell = sheet.getCell(2, c);
        if (cell.value instanceof Date) {
            const currentMonthIndex = cell.value.getMonth();
            cell.value = new Date(year, currentMonthIndex, 1);
        } else if (cell.text && cell.text.trim().match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d+)/)) {
            const match = cell.text.trim().match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d+)/);
            cell.value = `${match[1]}-${String(year).slice(-2)}`;
        }
        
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
    
    const allDatesMap = {};
    const dateColumnsInfo = [];
    const holidays = year === 2026 ? HOLIDAYS_2026 : HOLIDAYS_2027;
    const holidayNames = year === 2026 ? HOLIDAY_NAMES_2026 : HOLIDAY_NAMES_2027;
    
    monthsData.forEach(m => {
        for (let c = m.startCol; c <= m.endCol; c++) {
            const dayNumCell = sheet.getCell(4, c);
            let dateNum = null;
            if (dayNumCell.value !== null) {
                if (typeof dayNumCell.value === 'object' && dayNumCell.value.result !== undefined) {
                    dateNum = dayNumCell.value.result;
                } else if (typeof dayNumCell.value === 'number') {
                    dateNum = dayNumCell.value;
                } else if (typeof dayNumCell.value === 'string') {
                    const parsed = parseInt(dayNumCell.value, 10);
                    if (!isNaN(parsed)) dateNum = parsed;
                }
            }
            if (dateNum !== null) {
                const dateStr = `${year}-${String(m.monthIndex).padStart(2, '0')}-${String(dateNum).padStart(2, '0')}`;
                m.dateCols.push({ col: c, dateStr });
                sheet.getCell(3, c).value = getWeekdayName(dateStr);
                const isHoliday = holidays.has(dateStr);
                sheet.getCell(2, c).value = isHoliday ? (holidayNames[dateStr] || '공휴일') : (c === m.startCol ? m.name : null);
                allDatesMap[dateStr] = { col: c, monthIndex: m.monthIndex };
                dateColumnsInfo.push({ col: c, dateStr, isHoliday, isWeekend: isWeekend(dateStr), monthIndex: m.monthIndex });
            }
        }
    });
    
    const fixedConstraints = {};
    const allEmployeeNames = [
        'Park, JinWon', 'Lee, SangYong', 'Jeon, HyunChul', 'Jeong, SangHwa', 'Lee, ChangHyun',
        'Shin, JangSeop', 'Lee, JinWoo', 'Sin, MyungSub', 'Kim, SeokGi', 'Jeon, SeungJin',
        'Jung, ChangSung', 'Kim, YongSin', 'Lee, Joon Guen', 'Lim, ChaeGyu', 'Hwang, InSuk',
        'JiHo, Choi', 'Shin, YeongSeok'
    ];
    
    const EMPLOYEE_MAP = {};
    [...EMPLOYEES.dayWorkers, ...EMPLOYEES.siteWorkers].forEach(e => { EMPLOYEE_MAP[e.name] = e; });
    Object.keys(EMPLOYEES.shiftWorkers).forEach(team => {
        EMPLOYEES.shiftWorkers[team].forEach(e => { EMPLOYEE_MAP[e.name] = { ...e, team }; });
    });
    
    allEmployeeNames.forEach(name => { fixedConstraints[name] = {}; });
    
    dateColumnsInfo.forEach(info => {
        allEmployeeNames.forEach(name => {
            const config = EMPLOYEE_MAP[name];
            const mainCell = sheet.getCell(config.row, info.col);
            const noteCell = sheet.getCell(config.row + 1, info.col);
            if (['V', 'HV', 'SL', 'E'].includes(mainCell.text ? mainCell.text.trim() : "")) {
                fixedConstraints[name][info.dateStr] = { value: mainCell.text.trim(), note: noteCell.text.trim() };
            }
        });
    });
    
    const roster = {};
    allEmployeeNames.forEach(name => { roster[name] = {}; });
    const allShiftWorkersList = [...EMPLOYEES.shiftWorkers.A, ...EMPLOYEES.shiftWorkers.B, ...EMPLOYEES.shiftWorkers.C];

    // Helper to evaluate heavy patterns (DDN/DDON/DDDNN) to prevent concentration
    const countPatternsInString = (shiftsStr) => {
        let count = 0;
        // Count DDDNN first (superset), then DDON, then DDN (but avoid double-counting)
        let pos;
        pos = shiftsStr.indexOf('DDDNN');
        while (pos !== -1) { count++; pos = shiftsStr.indexOf('DDDNN', pos + 1); }
        pos = shiftsStr.indexOf('DDON');
        while (pos !== -1) { count++; pos = shiftsStr.indexOf('DDON', pos + 1); }
        // DDN that is NOT part of DDON or DDDNN
        for (let i = 0; i <= shiftsStr.length - 3; i++) {
            if (shiftsStr[i] === 'D' && shiftsStr[i+1] === 'D' && shiftsStr[i+2] === 'N') {
                // Check it's not DDON (i.e. next char after DDN is not 'N' forming DDNN, which is the normal cycle)
                // and not preceded by D forming DDDN
                const isPartOfDDON = (i + 3 < shiftsStr.length && shiftsStr[i+3] === 'O' && i + 4 < shiftsStr.length && shiftsStr[i+4] === 'N');
                // It's a DDN only if immediately followed by N (making it DDNN - normal) we skip
                // DDN is concerning when it's DD then N then something other than N
                if (i + 3 >= shiftsStr.length || shiftsStr[i+3] !== 'N') {
                    count++;
                }
            }
        }
        return count;
    };

    const dryRunPatternCount = (name, dateStr, newVal, m) => {
        const originalVal = roster[name][dateStr];
        roster[name][dateStr] = newVal;
        
        const mDates = dateColumnsInfo.filter(d => d.monthIndex === m);
        if (mDates.length === 0) {
            roster[name][dateStr] = originalVal;
            return 0;
        }
        const firstDateIdx = dateColumnsInfo.findIndex(d => d.dateStr === mDates[0].dateStr);
        const lastDateIdx = dateColumnsInfo.findIndex(d => d.dateStr === mDates[mDates.length - 1].dateStr);
        
        const startIdx = Math.max(0, firstDateIdx - 3);
        const endIdx = Math.min(dateColumnsInfo.length - 1, lastDateIdx + 3);
        
        const shifts = [];
        for (let i = startIdx; i <= endIdx; i++) {
            shifts.push(roster[name][dateColumnsInfo[i].dateStr] || 'O');
        }
        
        const result = countPatternsInString(shifts.join(''));
        roster[name][dateStr] = originalVal;
        return result;
    };

    // Get total pattern count for a worker in a specific month (using current roster state)
    const getPatternCountForMonth = (name, m) => {
        const mDates = dateColumnsInfo.filter(d => d.monthIndex === m);
        if (mDates.length === 0) return 0;
        const firstDateIdx = dateColumnsInfo.findIndex(d => d.dateStr === mDates[0].dateStr);
        const lastDateIdx = dateColumnsInfo.findIndex(d => d.dateStr === mDates[mDates.length - 1].dateStr);
        const startIdx = Math.max(0, firstDateIdx - 4);
        const endIdx = Math.min(dateColumnsInfo.length - 1, lastDateIdx + 4);
        const shifts = [];
        for (let i = startIdx; i <= endIdx; i++) {
            shifts.push(roster[name][dateColumnsInfo[i].dateStr] || 'O');
        }
        return countPatternsInString(shifts.join(''));
    };
    
    dateColumnsInfo.forEach(info => {
        const { dateStr, isHoliday, isWeekend } = info;
        EMPLOYEES.dayWorkers.forEach(emp => {
            roster[emp.name][dateStr] = fixedConstraints[emp.name][dateStr] ? fixedConstraints[emp.name][dateStr].value : (isWeekend || isHoliday ? 'O' : 'D');
        });
        EMPLOYEES.siteWorkers.forEach(emp => {
            if (fixedConstraints[emp.name][dateStr]) {
                roster[emp.name][dateStr] = fixedConstraints[emp.name][dateStr].value;
            } else {
                roster[emp.name][dateStr] = getSiteWorkerOffDays(emp.name, info.monthIndex, year).includes(getWeekdayName(dateStr)) ? 'O' : 'D';
            }
        });
        const baseCycle = ['D', 'D', 'N', 'N', 'O', 'O'];
        const dayIdx = getDayIndex(dateStr);
        Object.keys(EMPLOYEES.shiftWorkers).forEach(team => {
            const offset = team === 'A' ? 2 : (team === 'B' ? 4 : 0);
            EMPLOYEES.shiftWorkers[team].forEach(emp => {
                roster[emp.name][dateStr] = fixedConstraints[emp.name][dateStr] ? fixedConstraints[emp.name][dateStr].value : baseCycle[(dayIdx + offset) % 6];
            });
        });
    });
    
    // Ensure Sundays & Holidays do not exceed 4 Day workers from the very beginning (Initial Setup)
    dateColumnsInfo.forEach(info => {
        const { dateStr } = info;
        const isHolidayOrSun = holidays.has(dateStr) || isSunday(dateStr);
        if (!isHolidayOrSun) return;
        
        const getDayCount = () => allEmployeeNames.filter(n => roster[n][dateStr] === 'D' || roster[n][dateStr] === 'HV').length;
        
        let currentDayCount = getDayCount();
        let safetyVal = 0;
        while (currentDayCount > 4 && safetyVal < 30) {
            safetyVal++;
            // D를 O로 전환할 후보군 (고정 제약조건이 없는 D)
            const candidates = allEmployeeNames.filter(name => {
                if (fixedConstraints[name][dateStr]) return false;
                return roster[name][dateStr] === 'D';
            });
            if (candidates.length === 0) break;
            
            roster[candidates[0]][dateStr] = 'O';
            currentDayCount = getDayCount();
        }
    });
    
    dateColumnsInfo.forEach(info => {
        const { dateStr } = info;
        let nightCandidates = allShiftWorkersList.filter(emp => roster[emp.name][dateStr] === 'N').map(e => e.name);
        while (nightCandidates.length > 3) {
            let best = nightCandidates.sort((a, b) => {
                const countA = dateColumnsInfo.filter(d => d.dateStr < dateStr && roster[a][d.dateStr] === 'N').length;
                const countB = dateColumnsInfo.filter(d => d.dateStr < dateStr && roster[b][d.dateStr] === 'N').length;
                if (countB !== countA) return countB - countA;
                
                // Tiebreaker: prefer dropping the worker whose removal results in fewer team patterns
                const patA = dryRunPatternCount(a, dateStr, 'O', info.monthIndex);
                const patB = dryRunPatternCount(b, dateStr, 'O', info.monthIndex);
                return patA - patB;
            })[0];
            roster[best][dateStr] = 'O';
            nightCandidates = nightCandidates.filter(n => n !== best);
        }
    });
    
    EMPLOYEES.siteWorkers.forEach(emp => {
        for (let i = 1; i < dateColumnsInfo.length - 1; i++) {
            if (roster[emp.name][dateColumnsInfo[i].dateStr] === 'O' && roster[emp.name][dateColumnsInfo[i-1].dateStr] === 'D' && roster[emp.name][dateColumnsInfo[i+1].dateStr] === 'D') {
                roster[emp.name][dateColumnsInfo[i-1].dateStr] = 'O';
            }
        }
    });
    
    for (let m = 1; m <= 12; m++) {
        const monthDates = dateColumnsInfo.filter(info => info.monthIndex === m);
        const getEmpHours = (name) => monthDates.reduce((acc, info) => acc + (['D', 'V', 'SL', 'E', 'HV'].includes(roster[name][info.dateStr]) ? 8 : (roster[name][info.dateStr] === 'N' ? 11 : 0)), 0);
        
        const canAddDay = (name, dateStr) => {
            // 일요일 & 공휴일은 이미 4명이 찼다면 D를 새로 추가할 수 없음
            const isHolidayOrSun = holidays.has(dateStr) || isSunday(dateStr);
            if (isHolidayOrSun) {
                const dayCount = allEmployeeNames.filter(n => roster[n][dateStr] === 'D' || roster[n][dateStr] === 'HV').length;
                if (dayCount >= 4) return false;
            }
            
            const currentHours = getEmpHours(name);
            if (currentHours + 8 > 174) return false;
            
            const dateIdx = dateColumnsInfo.findIndex(d => d.dateStr === dateStr);
            if (dateIdx === -1) return false;
            
            const originalVal = roster[name][dateStr];
            roster[name][dateStr] = 'D';
            
            let weeklyHoursOk = true;
            for (let start = Math.max(0, dateIdx - 6); start <= Math.min(dateColumnsInfo.length - 7, dateIdx); start++) {
                let weeklyHours = 0;
                for (let k = 0; k < 7; k++) {
                    const checkDate = dateColumnsInfo[start + k].dateStr;
                    const val = roster[name][checkDate];
                    if (val === 'D' || val === 'HV') {
                        weeklyHours += 8;
                    } else if (val === 'N') {
                        weeklyHours += 11;
                    }
                }
                if (weeklyHours > 52) {
                    weeklyHoursOk = false;
                    break;
                }
            }
            
            let restOk = true;
            if (dateIdx >= 1) {
                const prev1 = dateColumnsInfo[dateIdx - 1].dateStr;
                if (roster[name][prev1] === 'N') restOk = false;
            }
            if (dateIdx >= 2) {
                const prev2 = dateColumnsInfo[dateIdx - 2].dateStr;
                if (roster[name][prev2] === 'N') restOk = false;
            }
            
            roster[name][dateStr] = originalVal;
            return weeklyHoursOk && restOk;
        };
        
        let iterations = 0;
        const workersToLimit = [...allShiftWorkersList, ...EMPLOYEES.siteWorkers];
        while (iterations < 500) {
            const over = workersToLimit.map(e => ({ name: e.name, h: getEmpHours(e.name) })).filter(e => e.h > 174).sort((a, b) => b.h - a.h);
            if (over.length === 0) break;
            
            const isSiteWorker = EMPLOYEES.siteWorkers.some(e => e.name === over[0].name);
            const candidates = [];
            
            for (let info of monthDates) {
                const { dateStr } = info;
                if (fixedConstraints[over[0].name][dateStr]) continue;
                if (roster[over[0].name][dateStr] !== 'D') continue;
                
                const dayCount = allEmployeeNames.filter(n => roster[n][dateStr] === 'D' || roster[n][dateStr] === 'HV').length;
                const isHolidayOrSun = holidays.has(dateStr) || isSunday(dateStr);
                const minNeeded = isHolidayOrSun ? 4 : (isSaturday(dateStr) ? 4 : 6);
                if (dayCount > minNeeded) {
                    let isAdjacentToOff = false;
                    const dateIdx = dateColumnsInfo.findIndex(d => d.dateStr === dateStr);
                    if (dateIdx > 0) {
                        const prevVal = roster[over[0].name][dateColumnsInfo[dateIdx - 1].dateStr];
                        if (prevVal === 'O' || prevVal === 'V' || prevVal === 'SL' || prevVal === 'E') isAdjacentToOff = true;
                    }
                    if (dateIdx < dateColumnsInfo.length - 1) {
                        const nextVal = roster[over[0].name][dateColumnsInfo[dateIdx + 1].dateStr];
                        if (nextVal === 'O' || nextVal === 'V' || nextVal === 'SL' || nextVal === 'E') isAdjacentToOff = true;
                    }
                    candidates.push({ dateStr, isAdjacentToOff });
                }
            }
            
            let dropped = false;
            if (candidates.length > 0) {
                if (isSiteWorker) {
                    // Prioritize candidates adjacent to off/vacation days so their off shifts are consecutive
                    candidates.sort((a, b) => {
                        if (a.isAdjacentToOff !== b.isAdjacentToOff) {
                            return a.isAdjacentToOff ? -1 : 1;
                        }
                        return 0;
                    });
                }
                roster[over[0].name][candidates[0].dateStr] = 'O';
                dropped = true;
            }
            
            if (!dropped) iterations = 500; else iterations++;
        }
        
        // Maximization phase: Add Day shifts for shift workers under 174h (balancing patterns within teams)
        const getTeamForWorker = (name) => {
            for (let t of ['A', 'B', 'C']) {
                if (EMPLOYEES.shiftWorkers[t].some(e => e.name === name)) return t;
            }
            return null;
        };
        
        let maxAdded = true;
        while (maxAdded) {
            maxAdded = false;
            const underLimitEmps = allShiftWorkersList
                .map(emp => ({ name: emp.name, hours: getEmpHours(emp.name) }))
                .filter(item => item.hours < 174)
                .sort((a, b) => a.hours - b.hours);
                
            if (underLimitEmps.length === 0) break;
            
            // Pre-compute current pattern counts for all shift workers this month
            const currentPatterns = {};
            allShiftWorkersList.forEach(emp => {
                currentPatterns[emp.name] = getPatternCountForMonth(emp.name, m);
            });
            
            const candidates = [];
            for (let emp of underLimitEmps) {
                for (let info of monthDates) {
                    const { dateStr } = info;
                    if (roster[emp.name][dateStr] === 'O' && !fixedConstraints[emp.name][dateStr]) {
                        if (canAddDay(emp.name, dateStr)) {
                            const patCount = dryRunPatternCount(emp.name, dateStr, 'D', m);
                            const team = getTeamForWorker(emp.name);
                            const teamMembers = EMPLOYEES.shiftWorkers[team].map(e => e.name);
                            const teamMaxPat = Math.max(...teamMembers.map(n => n === emp.name ? patCount : currentPatterns[n]));
                            const teamMinPat = Math.min(...teamMembers.map(n => n === emp.name ? patCount : currentPatterns[n]));
                            
                            candidates.push({
                                name: emp.name,
                                dateStr,
                                hours: emp.hours,
                                patCount,
                                teamImbalance: teamMaxPat - teamMinPat,
                                currentPat: currentPatterns[emp.name]
                            });
                        }
                    }
                }
            }
            
            if (candidates.length === 0) break;
            
            // Sort: prefer lowest team imbalance, then lowest individual pattern, then lowest hours
            candidates.sort((a, b) => {
                if (a.teamImbalance !== b.teamImbalance) return a.teamImbalance - b.teamImbalance;
                if (a.patCount !== b.patCount) return a.patCount - b.patCount;
                return a.hours - b.hours;
            });
            
            const bestChoice = candidates[0];
            roster[bestChoice.name][bestChoice.dateStr] = 'D';
            maxAdded = true;
        }
        
        // Post-maximization: Team-level pattern rebalancing (cross-date swaps)
        // For each team, find high-pattern members and low-pattern members,
        // then move D shifts from high→O and O→D on low to reduce pattern imbalance.
        const teams = { A: EMPLOYEES.shiftWorkers.A, B: EMPLOYEES.shiftWorkers.B, C: EMPLOYEES.shiftWorkers.C };
        Object.keys(teams).forEach(teamKey => {
            const teamMembers = teams[teamKey].map(e => e.name);
            let improved = true;
            let iterations = 0;
            while (improved && iterations < 100) {
                improved = false;
                iterations++;
                
                const memberPatterns = teamMembers.map(name => ({
                    name,
                    patCount: getPatternCountForMonth(name, m)
                }));
                
                const maxPat = Math.max(...memberPatterns.map(mp => mp.patCount));
                const minPat = Math.min(...memberPatterns.map(mp => mp.patCount));
                if (maxPat - minPat <= 1) break;
                
                const highMembers = memberPatterns.filter(mp => mp.patCount >= maxPat).sort((a, b) => b.patCount - a.patCount);
                const lowMembers = memberPatterns.filter(mp => mp.patCount <= minPat).sort((a, b) => a.patCount - b.patCount);
                
                let bestSwap = null;
                let bestImprovement = 0;
                
                for (let hi of highMembers) {
                    for (let lo of lowMembers) {
                        if (hi.name === lo.name) continue;
                        
                        // Strategy 1: Same-date swap (D↔O on the same date)
                        for (let info of monthDates) {
                            const { dateStr } = info;
                            if (fixedConstraints[hi.name][dateStr] || fixedConstraints[lo.name][dateStr]) continue;
                            
                            if (roster[hi.name][dateStr] === 'D' && roster[lo.name][dateStr] === 'O') {
                                if (!canAddDay(lo.name, dateStr)) continue;
                                const hiHoursAfter = getEmpHours(hi.name) - 8;
                                if (hiHoursAfter < 157) continue;
                                
                                const hiPatAfter = dryRunPatternCount(hi.name, dateStr, 'O', m);
                                const loPatAfter = dryRunPatternCount(lo.name, dateStr, 'D', m);
                                const afterMax = Math.max(hiPatAfter, loPatAfter);
                                const improvement = maxPat - afterMax;
                                
                                if (improvement > bestImprovement) {
                                    bestImprovement = improvement;
                                    bestSwap = { type: 'same', hiName: hi.name, loName: lo.name, dateStr };
                                }
                            }
                        }
                        
                        // Strategy 2: Cross-date swap (remove D from hi on date1, add D to lo on date2)
                        // Find dates where removing hi's D reduces their pattern count the most
                        const hiRemoveCandidates = [];
                        for (let info of monthDates) {
                            const { dateStr } = info;
                            const isHolidayOrSun = holidays.has(dateStr) || isSunday(dateStr);
                            if (isHolidayOrSun) continue; // 일요일/공휴일은 개별 Day 제거(Cross-date) 배제
                            if (fixedConstraints[hi.name][dateStr]) continue;
                            if (roster[hi.name][dateStr] !== 'D') continue;
                            
                            const hiPatAfter = dryRunPatternCount(hi.name, dateStr, 'O', m);
                            if (hiPatAfter < hi.patCount) {
                                hiRemoveCandidates.push({ dateStr, patAfter: hiPatAfter, reduction: hi.patCount - hiPatAfter });
                            }
                        }
                        
                        if (hiRemoveCandidates.length === 0) continue;
                        hiRemoveCandidates.sort((a, b) => b.reduction - a.reduction);
                        
                        // Find dates where adding D to lo doesn't increase their pattern count
                        const loAddCandidates = [];
                        for (let info of monthDates) {
                            const { dateStr } = info;
                            const isHolidayOrSun = holidays.has(dateStr) || isSunday(dateStr);
                            if (isHolidayOrSun) continue; // 일요일/공휴일은 개별 Day 추가(Cross-date) 배제
                            if (fixedConstraints[lo.name][dateStr]) continue;
                            if (roster[lo.name][dateStr] !== 'O') continue;
                            if (!canAddDay(lo.name, dateStr)) continue;
                            
                            const loPatAfter = dryRunPatternCount(lo.name, dateStr, 'D', m);
                            loAddCandidates.push({ dateStr, patAfter: loPatAfter, increase: loPatAfter - lo.patCount });
                        }
                        
                        if (loAddCandidates.length === 0) continue;
                        loAddCandidates.sort((a, b) => a.increase - b.increase);
                        
                        // Try best hi removal with best lo addition
                        for (let hiCand of hiRemoveCandidates.slice(0, 5)) {
                            for (let loCand of loAddCandidates.slice(0, 5)) {
                                const afterHi = hiCand.patAfter;
                                const afterLo = loCand.patAfter;
                                const afterMax = Math.max(afterHi, afterLo);
                                const improvement = maxPat - afterMax;
                                
                                if (improvement > bestImprovement) {
                                    // Check hi hours after removal
                                    const hiHoursAfter = getEmpHours(hi.name) - 8;
                                    if (hiHoursAfter < 157) continue;
                                    // Check lo hours after addition
                                    const loHoursAfter = getEmpHours(lo.name) + 8;
                                    if (loHoursAfter > 174) continue;
                                    
                                    bestImprovement = improvement;
                                    bestSwap = { 
                                        type: 'cross', 
                                        hiName: hi.name, loName: lo.name, 
                                        hiDate: hiCand.dateStr, loDate: loCand.dateStr 
                                    };
                                }
                            }
                        }
                    }
                }
                
                if (bestSwap && bestImprovement > 0) {
                    if (bestSwap.type === 'same') {
                        roster[bestSwap.hiName][bestSwap.dateStr] = 'O';
                        roster[bestSwap.loName][bestSwap.dateStr] = 'D';
                    } else {
                        roster[bestSwap.hiName][bestSwap.hiDate] = 'O';
                        roster[bestSwap.loName][bestSwap.loDate] = 'D';
                    }
                    improved = true;
                }
            }
        });
    }
    
    // Post-processing: Force Sunday & Holiday Day workers count to be EXACTLY 4
    dateColumnsInfo.forEach(info => {
        const { dateStr } = info;
        const isHolidayOrSun = holidays.has(dateStr) || isSunday(dateStr);
        if (!isHolidayOrSun) return;
        
        const m = info.monthIndex;
        const monthDates = dateColumnsInfo.filter(d => d.monthIndex === m);
        const getEmpHours = (name) => monthDates.reduce((acc, dInfo) => acc + (['D', 'V', 'SL', 'E', 'HV'].includes(roster[name][dInfo.dateStr]) ? 8 : (roster[name][dInfo.dateStr] === 'N' ? 11 : 0)), 0);
        
        const getDayCount = () => allEmployeeNames.filter(n => roster[n][dateStr] === 'D' || roster[n][dateStr] === 'HV').length;
        
        // 1. Day Count가 4명을 초과하는 경우: 초과한 만큼 Day 근무자를 Off로 전환
        let currentDayCount = getDayCount();
        let safetyVal = 0;
        while (currentDayCount > 4 && safetyVal < 20) {
            safetyVal++;
            // 고정 제약조건이 없고 현재 D인 직원 중, 월 근무시간이 가장 높은 직원을 우선 선택
            const candidates = allEmployeeNames.filter(name => {
                if (fixedConstraints[name][dateStr]) return false;
                return roster[name][dateStr] === 'D';
            }).sort((a, b) => getEmpHours(b) - getEmpHours(a));
            
            if (candidates.length === 0) break;
            
            roster[candidates[0]][dateStr] = 'O';
            currentDayCount = getDayCount();
        }
        
        // 2. Day Count가 4명 미만인 경우: 부족한 만큼 Off였던 직원을 Day로 전환
        currentDayCount = getDayCount();
        safetyVal = 0;
        while (currentDayCount < 4 && safetyVal < 20) {
            safetyVal++;
            // 고정 제약조건이 없고 현재 O이며, 월 근무시간이 가장 낮고, 전날 야간 근무자가 아니어야 하는 조건의 직원 필터링
            const candidates = allEmployeeNames.filter(name => {
                if (fixedConstraints[name][dateStr]) return false;
                if (roster[name][dateStr] !== 'O') return false;
                
                // 전날 야근 방지
                const dateIdx = dateColumnsInfo.findIndex(d => d.dateStr === dateStr);
                if (dateIdx > 0) {
                    const prevDateStr = dateColumnsInfo[dateIdx - 1].dateStr;
                    if (roster[name][prevDateStr] === 'N') return false;
                }
                return true;
            }).sort((a, b) => getEmpHours(a) - getEmpHours(b));
            
            if (candidates.length === 0) break;
            
            roster[candidates[0]][dateStr] = 'D';
            currentDayCount = getDayCount();
        }
    });
    
    dateColumnsInfo.forEach(info => {
        allEmployeeNames.forEach(name => {
            const config = EMPLOYEE_MAP[name];
            sheet.getCell(config.row, info.col).value = roster[name][info.dateStr];
            sheet.getCell(config.row + 1, info.col).value = fixedConstraints[name][info.dateStr] ? fixedConstraints[name][info.dateStr].note : '';
        });
    });
    return roster;
}

module.exports = {
    generateRoster,
    EMPLOYEES,
    HOLIDAYS_2026,
    HOLIDAYS_2027,
    isWeekend,
    isHoliday: (dateStr) => {
        const y = parseInt(dateStr.split('-')[0], 10);
        return y === 2026 ? HOLIDAYS_2026.has(dateStr) : HOLIDAYS_2027.has(dateStr);
    },
    getWeekdayName
};
