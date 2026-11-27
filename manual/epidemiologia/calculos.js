/* Cálculos puros compartidos por el dashboard y su verificación. */
const EpiModel = (() => {
  const CLARIDAD = ['Totalmente claro', 'Bastante claro', 'Poco claro', 'Nada claro'];
  const isNumber = value => typeof value === 'number' && Number.isFinite(value);
  const validWait = r => isNumber(r.espera_minutos) && r.espera_minutos >= 0;
  const validAge = r => Number.isInteger(r.edad) && r.edad >= 18 && r.edad <= 120;
  const validGrade = r => Number.isInteger(r.nota) && r.nota >= 1 && r.nota <= 7;
  const validClarity = r => CLARIDAD.includes(r.claridad);
  const low = r => ['Poco claro', 'Nada claro'].includes(r.claridad);
  const ageGroup = r => !validAge(r) ? 'Sin dato' : r.edad < 45 ? '18–44' : r.edad < 65 ? '45–64' : '65 o más';
  function select(rows, { jornada = '', edad = '', tipo = '' } = {}) {
    return rows.filter(r => (!jornada || r.jornada === jornada) && (!edad || ageGroup(r) === edad) && (!tipo || (r.tipo || 'Sin respuesta') === tipo));
  }
  function quantile(sorted, p) {
    if (!sorted.length) return null;
    const pos = (sorted.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  function analyze(rows, threshold = 30) {
    const valid = rows.filter(validClarity), paired = valid.filter(validWait);
    let a = 0, b = 0, c = 0, d = 0;
    for (const r of paired) { if (r.espera_minutos >= threshold) { if (low(r)) a++; else b++; } else { if (low(r)) c++; else d++; } }
    const p1 = a + b ? a / (a + b) : null, p0 = c + d ? c / (c + d) : null;
    const waits = rows.filter(validWait).map(r => r.espera_minutos).sort((x,y) => x-y), grades = rows.filter(validGrade);
    const nLow = valid.filter(low).length, nBad = grades.filter(r => r.nota < 5).length;
    return { n: rows.length, a,b,c,d,p1,p0, rp: p1 !== null && p0 !== null && p0 > 0 ? p1 / p0 : null, dp: p1 !== null && p0 !== null ? p1 - p0 : null,
      nValid: valid.length, nLow, prevalence: valid.length ? nLow / valid.length : null, nPair: paired.length, nExcluded: rows.length - paired.length,
      nUnknown: rows.filter(r => r.claridad === 'No sabe').length, nOmitted: rows.filter(r => !validClarity(r) && r.claridad !== 'No sabe').length,
      nWait: waits.length, nWaitMissing: rows.length - waits.length, nGrade: grades.length, nBad, bad: grades.length ? nBad / grades.length : null,
      median: quantile(waits,.5), q1: quantile(waits,.25), q3: quantile(waits,.75), threshold };
  }
  function distributions(rows) {
    const count = predicate => rows.filter(predicate).length;
    return {
      claridad: [...CLARIDAD.map(label=>({label,n:count(r=>r.claridad===label)})),{label:'No sabe',n:count(r=>r.claridad==='No sabe')},{label:'Sin respuesta',n:count(r=>!validClarity(r)&&r.claridad!=='No sabe')}],
      espera: [{label:'Menos de 20 min',n:count(r=>validWait(r)&&r.espera_minutos<20)},{label:'20 a <30 min',n:count(r=>validWait(r)&&r.espera_minutos>=20&&r.espera_minutos<30)},{label:'30 a <45 min',n:count(r=>validWait(r)&&r.espera_minutos>=30&&r.espera_minutos<45)},{label:'45 min o más',n:count(r=>validWait(r)&&r.espera_minutos>=45)},{label:'Sin dato de minutos',n:count(r=>!validWait(r))}],
      nota: [...Array.from({length:7},(_,i)=>({label:`Nota ${i+1}`,n:count(r=>r.nota===i+1)})),{label:'Sin nota',n:count(r=>!validGrade(r))}]
    };
  }
  return { CLARIDAD, validWait, validAge, validGrade, validClarity, low, ageGroup, select, quantile, analyze, distributions };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = EpiModel;
