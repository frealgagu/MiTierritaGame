// Ce que monte le code en français (t('…')), en trois parties. Lo que falta se lista con:
//   node tools/i18n-code.mjs fr
import part1 from './code1.js';
import part2 from './code2.js';
import part3 from './code3.js';
import editor from './editor.js';
import fiestas from './fiestas.js';
import music from './music.js';
import view3d from './view3d.js';

export default { ...part1, ...part2, ...part3, ...editor, ...fiestas, ...music, ...view3d };
