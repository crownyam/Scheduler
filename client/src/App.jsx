import React, { useState, useEffect } from 'react';
import { 
  Calendar, Save, Zap, CheckCircle2, AlertTriangle, 
  User, Clock, ShieldAlert, Loader2, Sparkles, RefreshCw,
  RotateCcw, Sun, Moon
} from 'lucide-react';
import './App.css';

const API_BASE = 'http://localhost:5000/api';

const EMPLOYEES = {
  dayWorkers: [
    { name: 'Park, JinWon', row: 5 },
    { name: 'Lee, SangYong', row: 7 },
    { name: 'Jeon, HyunChul', row: 9 }
  ],
  siteWorkers: [
    { name: 'Jeong, SangHwa', row: 16 },
    { name: 'Lee, ChangHyun', row: 18 }
  ],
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

const forceSundayHoliday4WorkersClient = (roster, dateInfo, employees, notes) => {
  const isSunday = (dateStr) => {
    const dInfo = dateInfo.find(d => d.dateStr === dateStr);
    return dInfo && dInfo.weekday === 'Sun';
  };
  
  dateInfo.forEach(info => {
    const { dateStr, isHoliday } = info;
    const isHolidayOrSun = isHoliday || isSunday(dateStr);
    if (!isHolidayOrSun) return;
    
    const getDayCount = () => employees.filter(n => roster[n][dateStr] === 'D' || roster[n][dateStr] === 'HV').length;
    
    // 1. Day Count가 4명을 초과하는 경우: 초과한 만큼 Day 근무자를 Off로 전환
    let currentDayCount = getDayCount();
    let safetyVal = 0;
    while (currentDayCount > 4 && safetyVal < 50) {
      safetyVal++;
      const candidates = employees.filter(name => {
        const note = notes && notes[name] && notes[name][dateStr];
        if (note && ['V', 'HV', 'SL', 'E'].includes(note.trim())) return false;
        return roster[name][dateStr] === 'D';
      });
      
      if (candidates.length === 0) break;
      
      roster[candidates[0]][dateStr] = 'O';
      currentDayCount = getDayCount();
    }
    
    // 2. Day Count가 4명 미만인 경우: 부족한 만큼 Off였던 직원을 Day로 전환
    currentDayCount = getDayCount();
    safetyVal = 0;
    while (currentDayCount < 4 && safetyVal < 50) {
      safetyVal++;
      const candidates = employees.filter(name => {
        const note = notes && notes[name] && notes[name][dateStr];
        if (note && ['V', 'HV', 'SL', 'E'].includes(note.trim())) return false;
        if (roster[name][dateStr] !== 'O') return false;
        
        // 전날 야근 방지
        const dateIdx = dateInfo.findIndex(d => d.dateStr === dateStr);
        if (dateIdx > 0) {
          const prevDateStr = dateInfo[dateIdx - 1].dateStr;
          if (roster[name][prevDateStr] === 'N') return false;
        }
        return true;
      });
      
      if (candidates.length === 0) break;
      
      roster[candidates[0]][dateStr] = 'D';
      currentDayCount = getDayCount();
    }
  });
};

function App() {
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]); // Undo history stack
  const [selectedMonth, setSelectedMonth] = useState(8); // Default to August (8)
  const [selectedYear, setSelectedYear] = useState(2026); // Year state: 2026 or 2027
  const [loading, setLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [activeCellEdit, setActiveCellEdit] = useState(null);
  const [editNotes, setEditNotes] = useState('');
  const [replacementPopover, setReplacementPopover] = useState(null); // { dateStr, type, position }
  
  // Theme state settings
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);
  
  // Employee name editing/swapping states
  const [activeEmployeeEdit, setActiveEmployeeEdit] = useState(null); // originalName
  const [employeeEditName, setEmployeeEditName] = useState('');
  const [employeeSwapTarget, setEmployeeSwapTarget] = useState('');

  useEffect(() => {
    fetchRosterInfo();
  }, []);

  const fetchRosterInfo = async (customPath = '') => {
    setLoading(true);
    try {
      const url = customPath ? `${API_BASE}/roster-info?filePath=${encodeURIComponent(customPath)}` : `${API_BASE}/roster-info`;
      const res = await fetch(url);
      const resData = await res.json();
      if (resData.success) {
        forceSundayHoliday4WorkersClient(resData.roster, resData.dateInfo, resData.employees, resData.notes);
        setData(resData);
        setHistory([]); // Clear history stack on fresh load
        showMessage('success', `Roster loaded successfully: ${resData.filePath.split('\\').pop()}`);
      } else {
        showMessage('danger', resData.message || 'Failed to load roster data.');
      }
    } catch (err) {
      showMessage('danger', 'Server is not running. Please start the backend server first.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/generate-roster`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const resData = await res.json();
      if (resData.success) {
        forceSundayHoliday4WorkersClient(resData.roster, resData.dateInfo, resData.employees, resData.notes);
        setData(resData);
        setHistory([]); // Clear history stack on fresh generation
        showMessage('success', 'Roster generated successfully! Saved sheets: 2026 Roster & 2027 Roster');
      } else {
        showMessage('danger', resData.message || 'Generation failed.');
      }
    } catch (err) {
      showMessage('danger', 'Connection failed. Server might be offline.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!data) return;
    setSaveLoading(true);
    try {
      const res = await fetch(`${API_BASE}/save-roster`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filePath: data.filePath,
          roster: data.roster,
          notes: data.notes,
          employeeGroups: data.employeeGroups
        })
      });
      const resData = await res.json();
      if (resData.success) {
        showMessage('success', 'Changes written and saved to Excel file successfully!');
      } else {
        showMessage('danger', resData.message || 'Failed to save changes.');
      }
    } catch (err) {
      showMessage('danger', 'Connection failed while saving.');
    } finally {
      setSaveLoading(false);
    }
  };

  const showMessage = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => {
      setMessage({ type: '', text: '' });
    }, 6000);
  };

  const openEmployeeEdit = (name) => {
    setActiveEmployeeEdit(name);
    setEmployeeEditName(name);
    setEmployeeSwapTarget('');
  };

  const closeEmployeeEdit = () => {
    setActiveEmployeeEdit(null);
  };

  const saveEmployeeEdit = () => {
    if (!data) return;
    setHistory(prev => [...prev, JSON.parse(JSON.stringify(data))]);
    const originalName = activeEmployeeEdit;
    
    const newRoster = { ...data.roster };
    const newNotes = { ...data.notes };
    const newEmployees = [...data.employees];
    const newEmployeeGroups = JSON.parse(JSON.stringify(data.employeeGroups));
    
    const updateGroupMember = (oldN, newN) => {
      newEmployeeGroups.dayWorkers.forEach(e => { if (e.name === oldN) e.name = newN; });
      newEmployeeGroups.siteWorkers.forEach(e => { if (e.name === oldN) e.name = newN; });
      Object.keys(newEmployeeGroups.shiftWorkers).forEach(team => {
        newEmployeeGroups.shiftWorkers[team].forEach(e => { if (e.name === oldN) e.name = newN; });
      });
    };
    
    if (employeeSwapTarget && employeeSwapTarget !== "") {
      const target = employeeSwapTarget;
      const startSwapDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
      
      // Swap roster shift values from selected month onwards
      Object.keys(newRoster[originalName]).forEach(dateStr => {
        if (dateStr >= startSwapDate) {
          const temp = newRoster[originalName][dateStr];
          newRoster[originalName][dateStr] = newRoster[target][dateStr];
          newRoster[target][dateStr] = temp;
        }
      });
      
      // Swap notes values from selected month onwards
      Object.keys(newNotes[originalName]).forEach(dateStr => {
        if (dateStr >= startSwapDate) {
          const temp = newNotes[originalName][dateStr];
          newNotes[originalName][dateStr] = newNotes[target][dateStr];
          newNotes[target][dateStr] = temp;
        }
      });
      
      showMessage('success', `${originalName}님과 ${target}님의 일정을 ${selectedYear}년 ${selectedMonth}월부터 서로 맞바꿨습니다.`);
    } else if (employeeEditName && employeeEditName.trim() !== "" && employeeEditName !== originalName) {
      const newName = employeeEditName.trim();
      
      newRoster[newName] = newRoster[originalName];
      delete newRoster[originalName];
      
      newNotes[newName] = newNotes[originalName];
      delete newNotes[originalName];
      
      const idx = newEmployees.indexOf(originalName);
      if (idx !== -1) {
        newEmployees[idx] = newName;
      }
      
      updateGroupMember(originalName, newName);
      
      showMessage('success', `직원 이름을 '${originalName}'에서 '${newName}'(으)로 변경했습니다.`);
    }
    
    setData({
      ...data,
      employees: newEmployees,
      roster: newRoster,
      notes: newNotes,
      employeeGroups: newEmployeeGroups
    });
    
    setActiveEmployeeEdit(null);
  };

  const getEmployeeAnnualStats = (name, year) => {
    if (!data) return { D: 0, N: 0, V: 0, HV: 0, SL: 0, E: 0, O: 0, hours: 0 };
    const yearDates = data.dateInfo.filter(d => parseInt(d.dateStr.split('-')[0], 10) === year);
    const counts = { D: 0, N: 0, V: 0, HV: 0, SL: 0, E: 0, O: 0 };
    yearDates.forEach(info => {
      const shift = data.roster[name][info.dateStr] || 'O';
      if (counts[shift] !== undefined) {
        counts[shift]++;
      } else {
        counts.O++;
      }
    });
    const hours = (counts.D + counts.V + counts.SL + counts.E + counts.HV) * 8 + (counts.N * 11);
    return { ...counts, hours };
  };

  const handleShiftChange = (name, dateStr, newShift) => {
    if (!data) return;
    
    // For Sundays/Holidays, enforce exactly 4 Day workers strictly on manual shift adjustments
    let currentDayCount = 0;
    data.employees.forEach(empName => {
      const val = data.roster[empName][dateStr];
      if (val === 'D' || val === 'HV') currentDayCount++;
    });
    
    const prevShift = data.roster[name][dateStr] || 'O';
    const dInfo = data.dateInfo.find(d => d.dateStr === dateStr);
    const isHolidayOrSun = dInfo && (dInfo.isHoliday || dInfo.weekday === 'Sun');
    
    if (isHolidayOrSun) {
      let nextDayCount = currentDayCount;
      const isPrevDay = prevShift === 'D' || prevShift === 'HV';
      const isNewDay = newShift === 'D' || newShift === 'HV';
      
      if (isPrevDay && !isNewDay) nextDayCount--;
      if (!isPrevDay && isNewDay) nextDayCount++;
      
      if (nextDayCount !== 4) {
        alert(`일요일 및 공휴일은 Day 근무자가 정확히 4명이어야 합니다. (변경 시 ${nextDayCount}명이 되므로 변경할 수 없습니다.)`);
        return;
      }
    }
    
    setHistory(prev => [...prev, JSON.parse(JSON.stringify(data))]);
    
    const updatedRoster = { ...data.roster };
    const updatedNotes = { ...data.notes };
    
    updatedRoster[name] = { ...updatedRoster[name], [dateStr]: newShift };
    
    const isAddingShift = (prevShift === 'O' && (newShift === 'D' || newShift === 'N' || newShift === 'HV')) ||
                          ((prevShift === 'D' || prevShift === 'HV') && newShift === 'N');
    
    if (isAddingShift) {
      const dateParts = dateStr.split('-');
      const year = parseInt(dateParts[0], 10);
      const monthIdx = parseInt(dateParts[1], 10);
      
      const monthStr = `${year}-${String(monthIdx).padStart(2, '0')}`;
      const monthDates = data.dateInfo.filter(d => d.dateStr.startsWith(monthStr));
      
      const counts = { D: 0, N: 0, V: 0, HV: 0, SL: 0, E: 0, O: 0 };
      monthDates.forEach(info => {
        const shift = updatedRoster[name][info.dateStr] || 'O';
        if (counts[shift] !== undefined) {
          counts[shift]++;
        } else {
          counts.O++;
        }
      });
      const hours = (counts.D + counts.V + counts.SL + counts.E + counts.HV) * 8 + (counts.N * 11);
      const isSiteWorker = data.employeeGroups.siteWorkers.some(e => e.name === name);
      
      if (hours > 174 || isSiteWorker) {
        let compCandidates = monthDates.filter(info => {
          if (info.dateStr === dateStr) return false;
          
          // 대체휴무일은 오늘 날짜보다 미래인 날 중에서만 선정
          const todayStr = new Date().toISOString().slice(0, 10);
          if (info.dateStr <= todayStr) return false;

          const shift = updatedRoster[name][info.dateStr] || 'O';
          if (shift !== 'D' && shift !== 'HV') return false;

          // Check if dropping this shift leaves enough Day workers on that day
          let dayCount = 0;
          data.employees.forEach(empName => {
            const val = updatedRoster[empName][info.dateStr];
            if (val === 'D' || val === 'HV') dayCount++;
          });
          const isHolidayOrSun = info.isHoliday || info.weekday === 'Sun';
          const isSat = info.weekday === 'Sat';
          if (isHolidayOrSun) {
            return (dayCount - 1 === 4);
          } else if (isSat) {
            return (dayCount - 1 >= 4);
          } else {
            return (dayCount - 1 >= 6);
          }
        });

        if (compCandidates.length === 0) {
          compCandidates = monthDates.filter(info => {
            if (info.dateStr === dateStr) return false;
            
            const todayStr = new Date().toISOString().slice(0, 10);
            if (info.dateStr <= todayStr) return false;

            const shift = updatedRoster[name][info.dateStr] || 'O';
            return (shift === 'D' || shift === 'HV');
          });
        }
        
        if (compCandidates.length > 0) {
          const adjacentCandidates = compCandidates.filter(info => {
            const dateIdx = data.dateInfo.findIndex(d => d.dateStr === info.dateStr);
            if (dateIdx > 0) {
              const prevVal = updatedRoster[name][data.dateInfo[dateIdx - 1].dateStr] || 'O';
              if (prevVal === 'O' || prevVal === 'V' || prevVal === 'SL' || prevVal === 'E') return true;
            }
            if (dateIdx < data.dateInfo.length - 1) {
              const nextVal = updatedRoster[name][data.dateInfo[dateIdx + 1].dateStr] || 'O';
              if (nextVal === 'O' || nextVal === 'V' || nextVal === 'SL' || nextVal === 'E') return true;
            }
            return false;
          });
          
          let compDate = null;

          // Assure consecutive 2 days off: if the day after dateStr is O, and the day after that is D/HV,
          // prioritize assigning compensatory off on that next-next day to merge them into consecutive O O.
          const dateIdx = data.dateInfo.findIndex(d => d.dateStr === dateStr);
          if (dateIdx !== -1 && dateIdx < data.dateInfo.length - 2) {
            const next1DateStr = data.dateInfo[dateIdx + 1].dateStr;
            const next2DateStr = data.dateInfo[dateIdx + 2].dateStr;
            const origNext1Shift = data.roster[name][next1DateStr] || 'O';
            const origNext2Shift = data.roster[name][next2DateStr] || 'O';

            if (origNext1Shift === 'O' && (origNext2Shift === 'D' || origNext2Shift === 'HV')) {
              const hasCandidate = compCandidates.some(c => c.dateStr === next2DateStr);
              if (hasCandidate) {
                compDate = next2DateStr;
              }
            }
          }

          if (!compDate) {
            if (adjacentCandidates.length > 0) {
              compDate = adjacentCandidates[adjacentCandidates.length - 1].dateStr;
            } else {
              compDate = compCandidates[compCandidates.length - 1].dateStr;
            }
          }
          
          updatedRoster[name][compDate] = 'O';
          updatedNotes[name] = {
            ...updatedNotes[name],
            [dateStr]: "대근",
            [compDate]: "대휴"
          };
          
          if (hours > 174) {
            showMessage('info', `${name}님의 월 근무시간이 174시간을 초과하여, ${compDate}의 Day 근무를 Off로 변경(대휴)하고 노트를 추가했습니다.`);
          } else {
            showMessage('info', `${name}님의 2일 연속 휴무 보장을 위해, ${compDate}의 Day 근무를 Off로 변경(대휴)하고 노트를 추가했습니다.`);
          }
        }
      } else {
        updatedNotes[name] = {
          ...updatedNotes[name],
          [dateStr]: "대근"
        };
      }
    } else {
      if (editNotes !== undefined && activeCellEdit && activeCellEdit.name === name && activeCellEdit.dateStr === dateStr) {
        updatedNotes[name] = { ...updatedNotes[name], [dateStr]: editNotes };
      }
    }
    
    setData({
      ...data,
      roster: updatedRoster,
      notes: updatedNotes
    });
    
    setActiveCellEdit(null);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prevData = history[history.length - 1];
    setData(prevData);
    setHistory(prev => prev.slice(0, -1));
    showMessage('success', '근무 변경 설정을 이전 상태로 되돌렸습니다 (실행 취소).');
  };

  const openCellEdit = (name, dateStr) => {
    const currentShift = data.roster[name][dateStr] || 'O';
    const currentNote = data.notes[name][dateStr] || '';
    setEditNotes(currentNote);
    setActiveCellEdit({ name, dateStr, currentShift });
  };

  // --- STATS & VALIDATIONS ENGINE ---
  
  // Calculate stats for a given employee and month
  const getEmployeeStats = (name, monthIdx) => {
    if (!data) return { D: 0, N: 0, V: 0, HV: 0, SL: 0, E: 0, O: 0, hours: 0 };
    
    const monthDates = data.dateInfo.filter(d => d.monthIndex === monthIdx && parseInt(d.dateStr.split('-')[0], 10) === selectedYear);
    const counts = { D: 0, N: 0, V: 0, HV: 0, SL: 0, E: 0, O: 0 };
    
    monthDates.forEach(info => {
      const shift = data.roster[name][info.dateStr] || 'O';
      if (counts[shift] !== undefined) {
        counts[shift]++;
      } else {
        counts.O++;
      }
    });
    
    const hours = (counts.D + counts.V + counts.SL + counts.E + counts.HV) * 8 + (counts.N * 11);
    return { ...counts, hours };
  };

  // Live validation of daily constraints in the selected month
  const validateDailyHeadcounts = () => {
    if (!data) return [];
    
    const violations = [];
    const monthDates = data.dateInfo.filter(d => d.monthIndex === selectedMonth && parseInt(d.dateStr.split('-')[0], 10) === selectedYear);
    
    monthDates.forEach(info => {
      let dayCount = 0;
      let nightCount = 0;
      
      data.employees.forEach(name => {
        const val = data.roster[name][info.dateStr];
        if (val === 'D' || val === 'HV') dayCount++;
        if (val === 'N') nightCount++;
      });
      
      const minNightNeeded = 3;
      const isHolidayOrSun = info.isHoliday || info.weekday === 'Sun';
      const isSat = info.weekday === 'Sat';
      let isDayViolated = false;
      let minDayNeededStr = '';
      
      if (isHolidayOrSun) {
        if (dayCount !== 4) {
          isDayViolated = true;
          minDayNeededStr = '정확히 4명이어야 함';
        }
      } else if (isSat) {
        if (dayCount < 4) {
          isDayViolated = true;
          minDayNeededStr = '최소 4명 미달';
        }
      } else {
        if (dayCount < 6) {
          isDayViolated = true;
          minDayNeededStr = '최소 6명 미달';
        }
      }
      
      if (isDayViolated) {
        violations.push(`${info.dateStr.split('-').slice(1).join('/')} (${info.weekday}) Day: ${dayCount}명 (${minDayNeededStr})`);
      }
      if (nightCount !== 3) {
        violations.push(`${info.dateStr.split('-').slice(1).join('/')} (${info.weekday}) Night: ${nightCount}명 (정확히 3명이어야 함)`);
      }
    });
    
    return violations;
  };

  // Live validation of individual schedule limits (Weekly 52h, Monthly 176h, Consecutive Nights)
  const validateIndividualRules = () => {
    if (!data) return [];
    
    const violations = [];
    const shiftWorkerNames = [];
    Object.keys(data.employeeGroups.shiftWorkers).forEach(team => {
      data.employeeGroups.shiftWorkers[team].forEach(e => {
        shiftWorkerNames.push(e.name);
      });
    });
    
    const siteWorkerNames = data.employeeGroups.siteWorkers.map(e => e.name);
    const workersToLimit = [...shiftWorkerNames, ...siteWorkerNames];
    
    // Check monthly hours for selected month (for shift and site workers)
    data.employees.forEach(name => {
      const isShiftOrSite = workersToLimit.includes(name);
      if (isShiftOrSite) {
        const stats = getEmployeeStats(name, selectedMonth);
        if (stats.hours > 174) {
          violations.push(`${name}: 월 근무시간 ${stats.hours}시간 (최대 174시간 초과)`);
        }
      }
    });
    
    const monthDates = data.dateInfo.filter(d => d.monthIndex === selectedMonth && parseInt(d.dateStr.split('-')[0], 10) === selectedYear);
    
    data.employees.forEach(name => {
      let consecutiveNights = 0;
      
      for (let i = 0; i < monthDates.length; i++) {
        const dateStr = monthDates[i].dateStr;
        const shift = data.roster[name][dateStr];
        
        if (shift === 'N') {
          consecutiveNights++;
          if (consecutiveNights >= 3) {
            violations.push(`${name}: ${dateStr}에 3일 연속 야간근무 발생`);
          }
          
          if (i + 1 < monthDates.length && i + 2 < monthDates.length) {
            const nextDate1 = monthDates[i+1].dateStr;
            const nextDate2 = monthDates[i+2].dateStr;
            const nextShift1 = data.roster[name][nextDate1];
            const nextShift2 = data.roster[name][nextDate2];
            
            if (nextShift1 !== 'N') {
              const isRest1 = nextShift1 === 'O' || nextShift1 === 'V' || nextShift1 === 'SL' || nextShift1 === 'E';
              const isRest2 = nextShift2 === 'O' || nextShift2 === 'V' || nextShift2 === 'SL' || nextShift2 === 'E';
              
              if (!isRest1 || !isRest2) {
                violations.push(`${name}: ${dateStr} 야간 근무 후 2일 휴무 미보장`);
              }
            }
          }
        } else {
          consecutiveNights = 0;
        }
      }
    });
    
    return violations;
  };

  // Live validation: Check the annual Night shifts count variation (for balance)
  const validateNightShiftsBalance = () => {
    if (!data) return [];
    
    const shiftWorkerNames = [];
    Object.keys(data.employeeGroups.shiftWorkers).forEach(team => {
      data.employeeGroups.shiftWorkers[team].forEach(e => {
        shiftWorkerNames.push(e.name);
      });
    });
    
    const nightCounts = {};
    shiftWorkerNames.forEach(name => {
      nightCounts[name] = 0;
      data.dateInfo.filter(d => parseInt(d.dateStr.split('-')[0], 10) === selectedYear).forEach(info => {
        if (data.roster[name][info.dateStr] === 'N') {
          nightCounts[name]++;
        }
      });
    });
    
    const counts = Object.values(nightCounts);
    const min = Math.min(...counts);
    const max = Math.max(...counts);
    
    if (max - min > 5) {
      return [`교대근무자 야간 근무 횟수 편차가 큽니다 (최소 ${min}회, 최대 ${max}회, 편차 ${max - min}회)`];
    }
    
    return [];
  };

  // Get replacement recommendations for a deficient or surplus headcount on a date
  const getReplacementRecommendations = (dateStr, shiftType, isSurplus) => {
    if (!data) return [];
    
    const shiftWorkerNames = [];
    Object.keys(data.employeeGroups.shiftWorkers).forEach(team => {
      data.employeeGroups.shiftWorkers[team].forEach(e => {
        shiftWorkerNames.push(e.name);
      });
    });
    
    const candidates = [];
    
    data.employees.forEach(name => {
      const currentShift = data.roster[name][dateStr] || 'O';
      
      if (isSurplus) {
        // Surplus: we want to change someone currently on shiftType (D or N) to Off (O)
        const isTargetShift = (shiftType === 'D' && (currentShift === 'D' || currentShift === 'HV')) ||
                              (shiftType === 'N' && currentShift === 'N');
                              
        if (isTargetShift) {
          // Calculate monthly hours after changing to O
          const monthStr = dateStr.slice(0, 7); // "YYYY-MM"
          const monthDates = data.dateInfo.filter(d => d.dateStr.startsWith(monthStr));
          
          let monthlyHours = 0;
          monthDates.forEach(info => {
            let val = data.roster[name][info.dateStr] || 'O';
            if (info.dateStr === dateStr) val = 'O'; // Dry run Off
            
            if (val === 'D' || val === 'V' || val === 'SL' || val === 'E' || val === 'HV') {
              monthlyHours += 8;
            } else if (val === 'N') {
              monthlyHours += 11;
            }
          });
          
          candidates.push({
            name,
            monthlyHours,
            isViola: false,
            violationText: '',
            targetShift: 'O'
          });
        }
      } else {
        // Deficit: we want to change someone currently on Off (O) or Day (D) [if target is Night] to shiftType (D or N)
        if (currentShift === 'O' || (shiftType === 'N' && currentShift === 'D')) {
          if (shiftType === 'N' && !shiftWorkerNames.includes(name)) return; // 야간근무 대체는 교대근무자(Shift)만 가능
          // Exclude Night -> Day transitions on adjacent days
          const dateIdx = data.dateInfo.findIndex(d => d.dateStr === dateStr);
          if (shiftType === 'D') {
            const prevDateStr = dateIdx > 0 ? data.dateInfo[dateIdx - 1].dateStr : null;
            const prevShift = prevDateStr ? (data.roster[name][prevDateStr] || 'O') : 'O';
            if (prevShift === 'N') return; // Skip candidate
          } else if (shiftType === 'N') {
            const nextDateStr = dateIdx < data.dateInfo.length - 1 ? data.dateInfo[dateIdx + 1].dateStr : null;
            const nextShift = nextDateStr ? (data.roster[name][nextDateStr] || 'O') : 'O';
            if (nextShift === 'D' || nextShift === 'HV') return; // Skip candidate

            // Prevent 3-day consecutive night shifts
            const getShift = (idx) => {
              if (idx < 0 || idx >= data.dateInfo.length) return 'O';
              const dStr = data.dateInfo[idx].dateStr;
              return data.roster[name][dStr] || 'O';
            };
            const prev1 = getShift(dateIdx - 1);
            const prev2 = getShift(dateIdx - 2);
            const next1 = getShift(dateIdx + 1);
            const next2 = getShift(dateIdx + 2);

            if (
              (prev2 === 'N' && prev1 === 'N') ||
              (prev1 === 'N' && next1 === 'N') ||
              (next1 === 'N' && next2 === 'N')
            ) {
              return; // Skip candidate
            }
          }

          // Dry-run schedule update
          const dryRunRoster = JSON.parse(JSON.stringify(data.roster));
          dryRunRoster[name][dateStr] = shiftType;
          
          const monthStr = dateStr.slice(0, 7); // "YYYY-MM"
          const monthDates = data.dateInfo.filter(d => d.dateStr.startsWith(monthStr));
          
          // Calculate dry-run monthly hours
          let monthlyHours = 0;
          monthDates.forEach(info => {
            const val = dryRunRoster[name][info.dateStr] || 'O';
            if (val === 'D' || val === 'V' || val === 'SL' || val === 'E' || val === 'HV') {
              monthlyHours += 8;
            } else if (val === 'N') {
              monthlyHours += 11;
            }
          });
          
          // Rolling 7-day weekly hours check
          let maxWeeklyHours = 0;
          if (dateIdx !== -1) {
            for (let start = Math.max(0, dateIdx - 6); start <= Math.min(data.dateInfo.length - 7, dateIdx); start++) {
              let weeklyHours = 0;
              for (let k = 0; k < 7; k++) {
                const val = dryRunRoster[name][data.dateInfo[start + k].dateStr] || 'O';
                if (val === 'D' || val === 'HV') {
                  weeklyHours += 8;
                } else if (val === 'N') {
                  weeklyHours += 11;
                }
              }
              if (weeklyHours > maxWeeklyHours) {
                maxWeeklyHours = weeklyHours;
              }
            }
          }
          
          // Consecutive nights check
          let consecutiveNights = 0;
          let consecutiveNightsViola = false;
          for (let i = 0; i < monthDates.length; i++) {
            const val = dryRunRoster[name][monthDates[i].dateStr] || 'O';
            if (val === 'N') {
              consecutiveNights++;
              if (consecutiveNights >= 3) {
                consecutiveNightsViola = true;
              }
            } else {
              consecutiveNights = 0;
            }
          }
          
          // Post-Night Rest check
          let postNightRestViola = false;
          for (let i = 0; i < monthDates.length - 2; i++) {
            const val = dryRunRoster[name][monthDates[i].dateStr] || 'O';
            if (val === 'N') {
              const next1 = dryRunRoster[name][monthDates[i+1].dateStr] || 'O';
              const next2 = dryRunRoster[name][monthDates[i+2].dateStr] || 'O';
              if (next1 !== 'N') {
                const isRest1 = next1 === 'O' || next1 === 'V' || next1 === 'SL' || next1 === 'E';
                const isRest2 = next2 === 'O' || next2 === 'V' || next2 === 'SL' || next2 === 'E';
                if (!isRest1 || !isRest2) {
                  postNightRestViola = true;
                }
              }
            }
          }
          
          const hoursLimitViola = monthlyHours > 174;
          const weeklyLimitViola = maxWeeklyHours > 52;
          
          const isSiteWorker = data.employeeGroups.siteWorkers.some(e => e.name === name);
          
          const hasDShiftToDrop = (hoursLimitViola || isSiteWorker) && monthDates.some(info => {
            if (info.dateStr === dateStr) return false;
            const s = dryRunRoster[name][info.dateStr] || 'O';
            return s === 'D' || s === 'HV';
          });
          
          const actualHoursLimitViola = hoursLimitViola && !hasDShiftToDrop;
          const isViola = actualHoursLimitViola || weeklyLimitViola || consecutiveNightsViola || postNightRestViola;
          
          const violations = [
            actualHoursLimitViola ? '월 174h 초과' : (hoursLimitViola ? '월 174h 초과(대체휴무 자동지정)' : null),
            (!hoursLimitViola && isSiteWorker && hasDShiftToDrop) ? '대체휴무 자동지정(2일휴무보장)' : null,
            weeklyLimitViola ? '주 52h 초과' : null,
            consecutiveNightsViola ? '야간3일연속' : null,
            postNightRestViola ? '야근후휴식미보장' : null
          ].filter(Boolean);
          
          candidates.push({
            name,
            monthlyHours,
            isViola,
            violationText: violations.join(', '),
            targetShift: shiftType
          });
        }
      }
    });
    
    // Sort candidates
    candidates.sort((a, b) => {
      if (isSurplus) {
        // Surplus: sort by monthly hours descending (highest hours first, to drop)
        return b.monthlyHours - a.monthlyHours;
      } else {
        // Deficit: Green first, sorted by monthly hours ascending
        if (a.isViola !== b.isViola) return a.isViola ? 1 : -1;
        return a.monthlyHours - b.monthlyHours;
      }
    });
    
    return candidates;
  };

  const openReplacementPopover = (e, dateStr, type) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setReplacementPopover({
      dateStr,
      type,
      position: {
        top: Math.max(10, rect.top - 220),
        left: Math.min(window.innerWidth - 280, rect.left)
      }
    });
  };

  const dailyViolations = validateDailyHeadcounts();
  const individualViolations = validateIndividualRules();
  const balanceViolations = validateNightShiftsBalance();
  const hasViolations = dailyViolations.length > 0 || individualViolations.length > 0;

  if (!data) {
    return (
      <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="stat-box" style={{ width: '400px', textAlign: 'center' }}>
          <h2>17명 근무표 자동 생성기</h2>
          <p style={{ color: 'var(--text-secondary)' }}>로컬 백엔드 서버에서 데이터를 읽어오는 중입니다...</p>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '20px' }}>
            <Loader2 className="animate-spin" size={32} color="#6366f1" />
          </div>
        </div>
      </div>
    );
  }

  const currentMonthInfo = data.months.find(m => m.monthIndex === selectedMonth);
  const currentMonthDates = data.dateInfo.filter(
    d => d.monthIndex === selectedMonth && parseInt(d.dateStr.split('-')[0], 10) === selectedYear
  );

  return (
    <div className="app-container" onClick={() => setReplacementPopover(null)}>
      {/* Header */}
      <header className="app-header">
        <div className="header-title">
          <h1>17명 근무표 자동 생성 툴</h1>
          <p>Excel Roster: {data.filePath.split('\\').pop()}</p>
        </div>
        <div className="header-controls">
          <button 
            className="btn btn-secondary" 
            onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            {theme === 'dark' ? '라이트 모드' : '다크 모드'}
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={handleUndo} 
            disabled={history.length === 0}
            title={history.length === 0 ? "되돌릴 변경 이력이 없습니다" : "마지막 근무 변경 취소 (실행 취소)"}
          >
            <RotateCcw size={16} /> 실행 취소 ({history.length})
          </button>
          <button className="btn btn-secondary" onClick={() => fetchRosterInfo()} disabled={loading}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Roster 새로고침
          </button>
          <button className="btn btn-primary" onClick={handleGenerate} disabled={loading}>
            <Zap size={16} /> 1년치 스케줄 자동 생성
          </button>
          <button className="btn btn-success" onClick={handleSave} disabled={saveLoading}>
            {saveLoading ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} 엑셀 파일 저장
          </button>
        </div>
      </header>

      {/* Message alerts */}
      {message.text && (
        <div className={`alert-item alert-${message.type === 'danger' ? 'danger' : 'success'}`} style={{ margin: '0 8px' }}>
          {message.type === 'danger' ? <ShieldAlert size={18} /> : <CheckCircle2 size={18} />}
          <div>{message.text}</div>
        </div>
      )}

      {/* Main Dashboard Layout */}
      <div className="dashboard-grid">
        
        {/* Roster Calendar Section */}
        <div className="roster-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Year Selector Tabs */}
              <div className="month-tabs" style={{ background: 'rgba(255, 255, 255, 0.05)' }}>
                <button 
                  className={`month-tab ${selectedYear === 2026 ? 'active' : ''}`}
                  onClick={() => setSelectedYear(2026)}
                >
                  2026년
                </button>
                <button 
                  className={`month-tab ${selectedYear === 2027 ? 'active' : ''}`}
                  onClick={() => setSelectedYear(2027)}
                >
                  2027년
                </button>
              </div>

              {/* Month Selector Tabs */}
              <div className="month-tabs">
                {data.months.map(m => {
                  const monthNameStr = m.name.split('-')[0];
                  const displayYearSuffix = String(selectedYear).slice(-2);
                  return (
                    <button 
                      key={m.monthIndex} 
                      className={`month-tab ${selectedMonth === m.monthIndex ? 'active' : ''}`}
                      onClick={() => setSelectedMonth(m.monthIndex)}
                    >
                      {monthNameStr}-{displayYearSuffix}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Color Code Legend */}
          <div className="legend-container">
            <div className="legend-item"><div className="legend-color cell-d"></div>D (Day)</div>
            <div className="legend-item"><div className="legend-color cell-n"></div>N (Night)</div>
            <div className="legend-item"><div className="legend-color cell-o"></div>O (Off)</div>
            <div className="legend-item"><div className="legend-color cell-v"></div>V (Vacation)</div>
            <div className="legend-item"><div className="legend-color cell-hv"></div>HV (Half Vac)</div>
            <div className="legend-item"><div className="legend-color cell-sl"></div>SL (Sick)</div>
            <div className="legend-item"><div className="legend-color cell-e"></div>E (Event)</div>
          </div>

          {/* Roster Grid Table */}
          <div className="table-wrapper">
            <table className="roster-table">
              <thead>
                {/* Row 1: Weekday names */}
                <tr className="header-row">
                  <th className="sticky-col">Employee</th>
                  {currentMonthDates.map((dInfo, idx) => {
                    const isPrevSun = idx > 0 && currentMonthDates[idx - 1].weekday === 'Sun';
                    return (
                      <React.Fragment key={dInfo.dateStr}>
                        {isPrevSun && <th className="spacer-col"></th>}
                        <th style={{ color: dInfo.isWeekend || dInfo.isHoliday ? '#ef4444' : 'var(--text-secondary)' }}>
                          {dInfo.weekday}
                        </th>
                      </React.Fragment>
                    );
                  })}
                  {/* Spacer & Summary Headers at the right end */}
                  <th className="spacer-col"></th>
                  <th className="summary-header">D</th>
                  <th className="summary-header">N</th>
                  <th className="summary-header">O</th>
                  <th className="summary-header">V</th>
                  <th className="summary-header">HV</th>
                  <th className="summary-header">SL</th>
                  <th className="summary-header">E</th>
                  <th className="summary-header">Total</th>
                </tr>
                {/* Row 2: Date Numbers */}
                <tr className="header-row date-numbers-row">
                  <th className="sticky-col">Date</th>
                  {currentMonthDates.map((dInfo, idx) => {
                    const isPrevSun = idx > 0 && currentMonthDates[idx - 1].weekday === 'Sun';
                    const dateNum = dInfo.dateStr.split('-')[2];
                    return (
                      <React.Fragment key={dInfo.dateStr + '-num'}>
                        {isPrevSun && <th className="spacer-col"></th>}
                        <th style={{ color: dInfo.isWeekend || dInfo.isHoliday ? '#ef4444' : '#fff' }}>
                          {dateNum}
                        </th>
                      </React.Fragment>
                    );
                  })}
                  <th className="spacer-col"></th>
                  <th colSpan="8" className="summary-header" style={{ fontSize: '10px' }}>근무 집계</th>
                </tr>
              </thead>
              <tbody>
                {/* Day Workers Group Header */}
                <tr className="group-header-row">
                  <td colSpan={currentMonthDates.length + 10} style={{ borderLeft: '4px solid var(--color-d)' }}>
                    ☀️ 주 5일 근무자 (Day Workers)
                  </td>
                </tr>
                {/* Day Workers Group */}
                {data.employeeGroups.dayWorkers.map(emp => (
                  <RosterRow 
                    key={emp.name} 
                    name={emp.name} 
                    dates={currentMonthDates} 
                    roster={data.roster}
                    notes={data.notes}
                    activeEdit={activeCellEdit}
                    openEdit={openCellEdit}
                    closeEdit={() => setActiveCellEdit(null)}
                    onShiftChange={handleShiftChange}
                    editNotes={editNotes}
                    setEditNotes={setEditNotes}
                    activeEmployeeEdit={activeEmployeeEdit}
                    openEmployeeEdit={openEmployeeEdit}
                    closeEmployeeEdit={closeEmployeeEdit}
                    saveEmployeeEdit={saveEmployeeEdit}
                    employeeEditName={employeeEditName}
                    setEmployeeEditName={setEmployeeEditName}
                    employeeSwapTarget={employeeSwapTarget}
                    setEmployeeSwapTarget={setEmployeeSwapTarget}
                    employeesList={data.employees}
                  />
                ))}

                {/* Site Workers Group Header */}
                <tr className="group-header-row">
                  <td colSpan={currentMonthDates.length + 10} style={{ borderLeft: '4px solid #10b981' }}>
                    🌐 현장 근무자 (Site Workers)
                  </td>
                </tr>
                {/* Site Workers Group */}
                {data.employeeGroups.siteWorkers.map((emp, idx) => (
                  <RosterRow 
                    key={emp.name} 
                    className={idx === 0 ? "black-separator" : ""}
                    name={emp.name} 
                    dates={currentMonthDates} 
                    roster={data.roster}
                    notes={data.notes}
                    activeEdit={activeCellEdit}
                    openEdit={openCellEdit}
                    closeEdit={() => setActiveCellEdit(null)}
                    onShiftChange={handleShiftChange}
                    editNotes={editNotes}
                    setEditNotes={setEditNotes}
                    activeEmployeeEdit={activeEmployeeEdit}
                    openEmployeeEdit={openEmployeeEdit}
                    closeEmployeeEdit={closeEmployeeEdit}
                    saveEmployeeEdit={saveEmployeeEdit}
                    employeeEditName={employeeEditName}
                    setEmployeeEditName={setEmployeeEditName}
                    employeeSwapTarget={employeeSwapTarget}
                    setEmployeeSwapTarget={setEmployeeSwapTarget}
                    employeesList={data.employees}
                  />
                ))}

                {/* Shift Workers Groups (Teams A, B, C) */}
                {Object.keys(data.employeeGroups.shiftWorkers).map((team) => (
                  <React.Fragment key={team}>
                    <tr className="group-header-row">
                      <td colSpan={currentMonthDates.length + 10} style={{ borderLeft: '4px solid var(--color-n)' }}>
                        🔄 교대근무자 - {team}조 (Shift Workers - Team {team})
                      </td>
                    </tr>
                    {data.employeeGroups.shiftWorkers[team].map((emp, idx) => (
                      <RosterRow 
                        key={emp.name} 
                        className={idx === 0 ? "black-separator" : ""}
                        name={emp.name} 
                        dates={currentMonthDates} 
                        roster={data.roster}
                        notes={data.notes}
                        activeEdit={activeCellEdit}
                        openEdit={openCellEdit}
                        closeEdit={() => setActiveCellEdit(null)}
                        onShiftChange={handleShiftChange}
                        editNotes={editNotes}
                        setEditNotes={setEditNotes}
                        activeEmployeeEdit={activeEmployeeEdit}
                        openEmployeeEdit={openEmployeeEdit}
                        closeEmployeeEdit={closeEmployeeEdit}
                        saveEmployeeEdit={saveEmployeeEdit}
                        employeeEditName={employeeEditName}
                        setEmployeeEditName={setEmployeeEditName}
                        employeeSwapTarget={employeeSwapTarget}
                        setEmployeeSwapTarget={setEmployeeSwapTarget}
                        employeesList={data.employees}
                      />
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
              
              {/* Daily headcounts footer summary */}
              <tfoot>
                {/* Day workers count */}
                <tr className="footer-row">
                  <td className="sticky-col">Day 근무자</td>
                  {currentMonthDates.map((dInfo, idx) => {
                    const isPrevSun = idx > 0 && currentMonthDates[idx - 1].weekday === 'Sun';
                    
                    let dayCount = 0;
                    data.employees.forEach(name => {
                      const val = data.roster[name][dInfo.dateStr];
                      if (val === 'D' || val === 'HV') dayCount++;
                    });
                    
                    const isHolidayOrSun = dInfo.isHoliday || dInfo.weekday === 'Sun';
                    const isSat = dInfo.weekday === 'Sat';
                    let isViolated = false;
                    let titleStr = `D: ${dayCount}명`;
                    
                    if (isHolidayOrSun) {
                      if (dayCount !== 4) {
                        isViolated = true;
                        titleStr = `Day 근무자 고정 인원 위반 (현재 ${dayCount}명, 정확히 4명 필요). 클릭하여 대체근무자 추천`;
                      }
                    } else if (isSat) {
                       if (dayCount < 4) {
                         isViolated = true;
                         titleStr = `Day 근무자 부족 (현재 ${dayCount}명, 최소 4명 필요). 클릭하여 대체근무자 추천`;
                       }
                    } else {
                       if (dayCount < 6) {
                         isViolated = true;
                         titleStr = `Day 근무자 부족 (현재 ${dayCount}명, 최소 6명 필요). 클릭하여 대체근무자 추천`;
                       }
                    }
                    
                    return (
                      <React.Fragment key={dInfo.dateStr + '-daycount'}>
                        {isPrevSun && <td className="spacer-col"></td>}
                        <td 
                          className={isViolated ? "count-warn" : "count-ok"}
                          onClick={(e) => isViolated && openReplacementPopover(e, dInfo.dateStr, 'D')}
                          title={titleStr}
                        >
                          {dayCount}
                          {isViolated && <span className="warning-icon">⚠</span>}
                        </td>
                      </React.Fragment>
                    );
                  })}
                  <td className="spacer-col"></td>
                  <td colSpan="8" style={{ background: 'rgba(0, 0, 0, 0.15)' }}></td>
                </tr>

                {/* Night workers count */}
                <tr className="footer-row">
                  <td className="sticky-col">Night 근무자</td>
                  {currentMonthDates.map((dInfo, idx) => {
                    const isPrevSun = idx > 0 && currentMonthDates[idx - 1].weekday === 'Sun';
                    
                    let nightCount = 0;
                    data.employees.forEach(name => {
                      const val = data.roster[name][dInfo.dateStr];
                      if (val === 'N') nightCount++;
                    });
                    
                    const isViolated = nightCount !== 3;
                    
                    return (
                      <React.Fragment key={dInfo.dateStr + '-nightcount'}>
                        {isPrevSun && <td className="spacer-col"></td>}
                        <td 
                          className={isViolated ? "count-warn" : "count-ok"}
                          onClick={(e) => isViolated && openReplacementPopover(e, dInfo.dateStr, 'N')}
                          title={isViolated ? (nightCount < 3 ? `Night 근무자 부족 (현재 ${nightCount}명, 3명 필요). 클릭하여 대체추천` : `Night 근무자 초과 (현재 ${nightCount}명, 3명 필요). 클릭하여 대상을 Off로 변경`) : `N: ${nightCount}명`}
                        >
                          {nightCount}
                          {isViolated && <span className="warning-icon">⚠</span>}
                        </td>
                      </React.Fragment>
                    );
                  })}
                  <td className="spacer-col"></td>
                  <td colSpan="8" style={{ background: 'rgba(0, 0, 0, 0.15)' }}></td>
                </tr>

                {/* Extra support count */}
                <tr className="footer-row">
                  <td className="sticky-col" style={{ borderBottom: 'none' }}>Extra 인원</td>
                  {currentMonthDates.map((dInfo, idx) => {
                    const isPrevSun = idx > 0 && currentMonthDates[idx - 1].weekday === 'Sun';
                    
                    let dayCount = 0;
                    let nightCount = 0;
                    data.employees.forEach(name => {
                      const val = data.roster[name][dInfo.dateStr];
                      if (val === 'D' || val === 'HV') dayCount++;
                      if (val === 'N') nightCount++;
                    });
                    
                    const minDayNeeded = (dInfo.isHoliday || dInfo.isWeekend) ? 4 : 6;
                    const minNightNeeded = 3;
                    
                    const excessDay = Math.max(0, dayCount - minDayNeeded);
                    const excessNight = Math.max(0, nightCount - minNightNeeded);
                    const extraCount = excessDay + excessNight;
                    
                    return (
                      <React.Fragment key={dInfo.dateStr + '-extracount'}>
                        {isPrevSun && <td className="spacer-col"></td>}
                        <td style={{ color: extraCount > 0 ? '#10b981' : 'var(--text-secondary)' }}>
                          +{extraCount}
                        </td>
                      </React.Fragment>
                    );
                  })}
                  <td className="spacer-col"></td>
                  <td colSpan="8" style={{ background: 'rgba(0, 0, 0, 0.15)', borderBottom: 'none' }}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Sidebar Analytics */}
        <div className="sidebar-card">
          {/* Monthly stats list */}
          <div className="stat-box">
            <h3><Clock size={18} /> 직원 근무 요약 ({currentMonthInfo.name})</h3>
            <div className="stat-wrapper" style={{ overflowY: 'auto', maxHeight: '350px' }}>
              <div className="stat-list">
                {data.employees.map(name => {
                  const stats = getEmployeeStats(name, selectedMonth);
                  let hoursClass = 'hours-normal';
                  if (stats.hours > 168) hoursClass = 'hours-warning';
                  if (stats.hours > 176) hoursClass = 'hours-violated';
                  
                  return (
                    <div className="stat-item" key={name + '-stat'}>
                      <span className="stat-name">{name}</span>
                      <div className="stat-val-container">
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          D:{stats.D} N:{stats.N} V:{stats.V} E:{stats.E}
                        </span>
                        <span className={`stat-hours ${hoursClass}`}>{stats.hours}h</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Annual stats list */}
          <div className="stat-box">
            <h3><Calendar size={18} /> 직원 연간 근무 요약 ({selectedYear}년)</h3>
            <div className="stat-wrapper" style={{ overflowY: 'auto', maxHeight: '320px' }}>
              <div className="stat-list">
                {data.employees.map(name => {
                  const annualStats = getEmployeeAnnualStats(name, selectedYear);
                  return (
                    <div className="stat-item" key={name + '-annual-stat'} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '6px', marginBottom: '4px' }}>
                      <span className="stat-name" style={{ fontWeight: '600' }}>{name}</span>
                      <div className="stat-val-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          D:<strong style={{ color: '#38bdf8' }}>{annualStats.D}</strong> | N:<strong style={{ color: '#6366f1' }}>{annualStats.N}</strong> | V:<strong style={{ color: '#f59e0b' }}>{annualStats.V}</strong>
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          HV:<strong style={{ color: '#fb923c' }}>{annualStats.HV}</strong> | SL:<strong style={{ color: '#ef4444' }}>{annualStats.SL}</strong> | E:<strong style={{ color: '#a855f7' }}>{annualStats.E}</strong> | Total:<strong style={{ color: '#10b981' }}>{annualStats.hours}h</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Validation box */}
          <div className="stat-box">
            <h3>
              {hasViolations ? <ShieldAlert size={18} color="#ef4444" /> : <CheckCircle2 size={18} color="#10b981" />} 
              근무 제약 조건 검증
            </h3>
            
            <div className="alert-list" style={{ maxHeight: '280px', overflowY: 'auto' }}>
              {dailyViolations.length === 0 && individualViolations.length === 0 ? (
                <div className="alert-item alert-success">
                  <CheckCircle2 size={16} />
                  <div>모든 제약조건이 충족되었습니다 (최소근무인원, 월 최대 176시간, 주 최대 52시간, 야근 후 휴무 보장 완료).</div>
                </div>
              ) : (
                <>
                  {dailyViolations.map((err, idx) => (
                    <div className="alert-item alert-danger" key={idx}>
                      <AlertTriangle size={16} />
                      <div>{err}</div>
                    </div>
                  ))}
                  {individualViolations.map((err, idx) => (
                    <div className="alert-item alert-danger" key={idx + 100}>
                      <ShieldAlert size={16} />
                      <div>{err}</div>
                    </div>
                  ))}
                </>
              )}
              {balanceViolations.map((err, idx) => (
                <div className="alert-item alert-danger" style={{ background: 'rgba(234, 179, 8, 0.1)', borderColor: 'rgba(234, 179, 8, 0.2)', color: '#fef08a' }} key={idx + 200}>
                  <AlertTriangle size={16} />
                  <div>{err}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      {/* Floating Smart Replacement Popover Card */}
      {replacementPopover && (() => {
        const dateStr = replacementPopover.dateStr;
        const type = replacementPopover.type;
        
        let isSurplus = false;
        if (type === 'D') {
          let dayCount = 0;
          data.employees.forEach(name => {
            const val = data.roster[name][dateStr];
            if (val === 'D' || val === 'HV') dayCount++;
          });
          const dInfo = data.dateInfo.find(d => d.dateStr === dateStr);
          const isHolidayOrSun = dInfo.isHoliday || dInfo.weekday === 'Sun';
          const isSat = dInfo.weekday === 'Sat';
          if (isHolidayOrSun || isSat) {
             isSurplus = dayCount > 4;
          } else {
             isSurplus = dayCount > 6;
          }
        } else if (type === 'N') {
          let nightCount = 0;
          data.employees.forEach(name => {
            if (data.roster[name][dateStr] === 'N') nightCount++;
          });
          isSurplus = nightCount > 3;
        }
        
        const recommendations = getReplacementRecommendations(dateStr, type, isSurplus);
        
        return (
          <div 
            className="replacement-popover"
            style={{ top: replacementPopover.position.top, left: replacementPopover.position.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <h4>
              <span>대체 추천 ({type === 'D' ? 'Day' : 'Night'} {isSurplus ? '초과 감축' : '부족 투입'})</span>
              <button 
                onClick={() => setReplacementPopover(null)}
                style={{ border: 'none', background: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '14px' }}
              >
                ×
              </button>
            </h4>
            <div className="replacement-list">
              {recommendations.length === 0 ? (
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', padding: '4px' }}>
                  {isSurplus ? "감축 가능한 근무자가 없습니다." : "추천 가능한 대체근무자가 없습니다."}
                </div>
              ) : (
                recommendations.slice(0, 5).map(cand => (
                  <div 
                    key={cand.name} 
                    className={`replacement-item ${cand.isViola ? "violation" : "ok"}`}
                    title={cand.isViola ? `경고: ${cand.violationText}` : "제약 조건 충족"}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                       <span style={{ fontWeight: 'bold', color: '#fff' }}>{cand.name}</span>
                      <span style={{ fontSize: '9px', color: cand.isViola ? '#fca5a5' : 'var(--text-secondary)' }}>
                        월 {cand.monthlyHours}h {cand.isViola && `(⚠ ${cand.violationText.split(',')[0]})`}
                      </span>
                    </div>
                    <button 
                      className="replacement-btn"
                      onClick={() => {
                        handleShiftChange(cand.name, dateStr, cand.targetShift);
                        setReplacementPopover(null);
                      }}
                    >
                      {isSurplus ? 'Off지정' : '지정'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// Sub-component: Roster row for an employee
function RosterRow({ 
  name, dates, roster, notes, activeEdit, openEdit, closeEdit, onShiftChange, className, editNotes, setEditNotes,
  activeEmployeeEdit, openEmployeeEdit, closeEmployeeEdit, saveEmployeeEdit, employeeEditName, setEmployeeEditName,
  employeeSwapTarget, setEmployeeSwapTarget, employeesList
}) {
  // Calculate live summary statistics for the employee
  const counts = { D: 0, N: 0, O: 0, V: 0, HV: 0, SL: 0, E: 0 };
  dates.forEach(dInfo => {
    const shift = roster[name][dInfo.dateStr] || 'O';
    if (counts[shift] !== undefined) {
      counts[shift]++;
    } else {
      counts.O++;
    }
  });
  const hours = (counts.D + counts.V + counts.SL + counts.E + counts.HV) * 8 + (counts.N * 11);

  const isEditingEmployee = activeEmployeeEdit === name;

  return (
    <>
      {/* Main schedule row */}
      <tr className={className}>
        <td 
          className={`sticky-col employee-name-cell ${isEditingEmployee ? 'editing-employee-cell' : ''}`}
          style={{ position: 'relative', cursor: 'pointer' }}
          onClick={(e) => {
            e.stopPropagation();
            if (isEditingEmployee) {
              closeEmployeeEdit();
            } else {
              openEmployeeEdit(name);
            }
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
            <span>{name}</span>
            <span style={{ fontSize: '9px', color: 'rgba(255,255,255,0.3)' }}>✏️</span>
          </div>
          
          {isEditingEmployee && (
            <div 
              className="employee-edit-popover" 
              onClick={e => e.stopPropagation()}
            >
              <h5 style={{ margin: '0 0 4px 0', fontSize: '11px', color: 'var(--text-primary)', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '4px' }}>직원 정보 수정/교대</h5>
              <div>
                <label style={{ display: 'block', fontSize: '9px', color: 'var(--text-secondary)', marginBottom: '2px' }}>이름 수정</label>
                <input 
                  type="text"
                  value={employeeEditName}
                  onChange={e => setEmployeeEditName(e.target.value)}
                />
              </div>
              
              <div>
                <label style={{ display: 'block', fontSize: '9px', color: 'var(--text-secondary)', marginBottom: '2px' }}>다른 직원과 근무 교대</label>
                <select
                  value={employeeSwapTarget}
                  onChange={e => setEmployeeSwapTarget(e.target.value)}
                >
                  <option value="">-- 선택 안함 --</option>
                  {employeesList.filter(e => e !== name).map(eName => (
                    <option key={eName} value={eName}>{eName}</option>
                  ))}
                </select>
              </div>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                <button 
                  onClick={closeEmployeeEdit}
                  style={{ padding: '3px 6px', fontSize: '10px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px', cursor: 'pointer' }}
                >
                  취소
                </button>
                <button 
                  onClick={saveEmployeeEdit}
                  style={{ padding: '3px 6px', fontSize: '10px', background: '#10b981', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  저장
                </button>
              </div>
            </div>
          )}
        </td>
        {dates.map((dInfo, idx) => {
          const isPrevSun = idx > 0 && dates[idx - 1].weekday === 'Sun';
          const shift = roster[name][dInfo.dateStr] || 'O';
          const lowerShift = shift.toLowerCase();
          
          const isEditing = activeEdit && activeEdit.name === name && activeEdit.dateStr === dInfo.dateStr;
          
          return (
            <React.Fragment key={dInfo.dateStr + '-cell'}>
              {isPrevSun && <td className="spacer-col"></td>}
              <td 
                className={`cell-shift cell-${lowerShift} ${isEditing ? 'editing-cell' : ''}`}
                onClick={() => openEdit(name, dInfo.dateStr)}
              >
                {shift}
                
                {/* Popover selector when editing */}
                {isEditing && (
                  <div className="shift-select-popover" onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {['D', 'N', 'O', 'V', 'HV', 'SL', 'E'].map(s => (
                        <button 
                          key={s} 
                          className={`popover-btn cell-${s.toLowerCase()}`}
                          onClick={() => onShiftChange(name, dInfo.dateStr, s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <input 
                      type="text" 
                      placeholder="메모 입력" 
                      value={editNotes} 
                      onChange={(e) => setEditNotes(e.target.value)}
                      style={{ marginTop: '6px', padding: '2px 4px', fontSize: '10px', width: '100px' }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                      <button onClick={closeEdit} style={{ fontSize: '9px', cursor: 'pointer' }}>취소</button>
                      <button onClick={() => onShiftChange(name, dInfo.dateStr, shift)} style={{ fontSize: '9px', cursor: 'pointer', fontWeight: 'bold' }}>저장</button>
                    </div>
                  </div>
                )}
              </td>
            </React.Fragment>
          );
        })}
        {/* Summary columns rendering at the right end */}
        <td className="spacer-col"></td>
        <td className="summary-col" style={{ color: '#38bdf8' }}>{counts.D}</td>
        <td className="summary-col" style={{ color: '#6366f1' }}>{counts.N}</td>
        <td className="summary-col" style={{ color: '#94a3b8' }}>{counts.O}</td>
        <td className="summary-col" style={{ color: '#f59e0b' }}>{counts.V}</td>
        <td className="summary-col" style={{ color: '#fb923c' }}>{counts.HV}</td>
        <td className="summary-col" style={{ color: '#ef4444' }}>{counts.SL}</td>
        <td className="summary-col" style={{ color: '#a855f7' }}>{counts.E}</td>
        <td className="summary-col" style={{ color: '#10b981' }}>{hours}h</td>
      </tr>
      
      {/* Notes/description row */}
      <tr className="note-row">
        <td className="sticky-col" style={{ color: 'var(--text-secondary)', fontWeight: 'normal', fontSize: '10px' }}>Notes</td>
        {dates.map((dInfo, idx) => {
          const isPrevSun = idx > 0 && dates[idx - 1].weekday === 'Sun';
          const note = notes[name] ? notes[name][dInfo.dateStr] : '';
          return (
            <React.Fragment key={dInfo.dateStr + '-note'}>
              {isPrevSun && <td className="spacer-col"></td>}
              <td title={note}>{note}</td>
            </React.Fragment>
          );
        })}
        {/* Summary padding cells */}
        <td className="spacer-col"></td>
        <td colSpan="8" className="summary-col" style={{ background: 'rgba(0,0,0,0.02)' }}></td>
      </tr>
    </>
  );
}

export default App;

