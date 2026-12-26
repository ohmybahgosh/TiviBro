/* The letters of scripts other than Latin, for comparing titles (media-metadata.js and tvdb.js, which fold accents
   and keep a-z and 0-9 themselves).  Without them "Бэтмен" and "Матрица" were both an empty name, so a title in
   Cyrillic, Greek, Arabic, Hebrew, Hindi, Thai, Chinese, Japanese or Korean could never be matched.
   Plain ES5 for Node 0.12: no \p{...}. */
'use strict';
var KEPT = new RegExp('[\u0370-\u0373\u0376-\u037d\u0386\u0388-\u0481\u048a-\u052f\u0531-\u0556\u0561-\u0587\u05d0-\u05ea\u0620-\u063a\u0641-\u064a\u0660-\u0669\u066e-\u06d3\u06f0-\u06fc' +
  '\u0900-\u093b\u093d-\u0963\u0966-\u096f\u0971-\u0dff\u0e01-\u0e4e\u0e50-\u0e59\u0e81-\u0ed9\u10a0-\u10ff\u3041-\u3096\u30a1-\u30fa\u30fc\u3400-\u9fff\uac00-\ud7a3]');
// One letter written two ways: providers and guides leave these marks out.
var SAME = { 'ё': 'е', 'آ': 'ا', 'أ': 'ا', 'إ': 'ا', 'ى': 'ي', 'ά': 'α', 'έ': 'ε', 'ή': 'η', 'ί': 'ι', 'ό': 'ο', 'ύ': 'υ', 'ώ': 'ω', 'ϊ': 'ι', 'ϋ': 'υ', 'ΐ': 'ι', 'ΰ': 'υ', 'ς': 'σ' };
// The letter to compare by (ch in lower case), or '' for a mark, a sign or a space.
module.exports = function (ch) { return SAME[ch] || (KEPT.test(ch) ? ch : ''); };
