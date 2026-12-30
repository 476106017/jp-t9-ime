// 界面文字：按浏览器首选语言选中文 / 日语 / 英语，其余一律日语。网址加 ?lang=zh|ja|en 可临时指定。
(function (root) {
  const TEXT = {
    zh: {
      htmlLang: 'zh-CN',
      title: '日语九键输入法', name: '日语九键',
      loading: '词库加载中…', words: n => `词条 ${n}`, loadFailed: '词库加载失败：',
      settings: '设置', copy: '复制', wipe: '清空文本', forget: '清除学习记录',
      placeholder: '在此输入…', more: '展开候选',
      voiceTitle: '浊音、小假名、「っ」的输入方式',
      voiceLong: '长按假名键（右下角是空格）',
      voiceKey: '右下角「゛゜小」键（按完假名再按）',
      phoneOrder: '数字按手机顺序排列（1 2 3 在上排）',
      holdTime: '长按触发时间', ms: '毫秒',
      approx: '近似匹配：漏按浊点或「っ」时也给出候选（带「似」角标）',
      apk: '下载安卓版',
      send: '发送', search: '搜索', go: '前往', next: '下一项', done: '完成',
      similarMark: '似', similarTip: '近似匹配：补上了漏按的浊点、小假名或「っ」',
      space: '空格', select: '选定', clear: '重输', dismiss: '清除联想', newline: '换行', confirm: '确定',
      helpLong: '点按：清音。长按：浊音、半浊音、小假名（た键长按含 っ，は键长按含 ぱ）。滑动：直接指定假名。长按后滑动：指定浊音或小假名（有两种可能时显示波浪线）。',
      helpKey: '点按：清音。浊音、半浊音、小假名：按完再按右下角「゛゜小」（た行含 っ，は行含 ぱ）。滑动：直接指定假名。',
      helpKeys: '电脑键盘：0–9，- 或 * 为浊点，空格选首词，回车确定。'
    },
    ja: {
      htmlLang: 'ja',
      title: '日本語テンキー入力', name: '日本語テンキー',
      loading: '辞書を読み込み中…', words: n => `${n} 語`, loadFailed: '辞書を読み込めませんでした：',
      settings: '設定', copy: 'コピー', wipe: '本文を消去', forget: '学習を消去',
      placeholder: 'ここに入力されます…', more: '候補をすべて表示',
      voiceTitle: '濁点・小文字・「っ」の入力方法',
      voiceLong: 'かなキーを長押し（右下は空白キー）',
      voiceKey: '右下の「゛゜小」キー（かなの後に押す）',
      phoneOrder: '数字を電話の並びにする（上段が 1 2 3）',
      holdTime: '長押しの判定時間', ms: 'ミリ秒',
      approx: 'あいまい一致：濁点や「っ」を省いても候補を表示（「似」マーク付き）',
      apk: 'Android版をダウンロード',
      send: '送信', search: '検索', go: '移動', next: '次へ', done: '完了',
      similarMark: '似', similarTip: 'あいまい一致：省かれた濁点・小文字・「っ」を補いました',
      space: '空白', select: '選択', clear: 'クリア', dismiss: '閉じる', newline: '改行', confirm: '確定',
      helpLong: 'タップ：清音。長押し：濁音・半濁音・小文字（たキーは「っ」、はキーは「ぱ」行も含む）。フリック：かなを直接指定。長押し後にフリック：濁音・小文字を指定（二通りある場合は波線）。',
      helpKey: 'タップ：清音。濁音・半濁音・小文字はかなの後に右下の「゛゜小」（た行は「っ」、は行は「ぱ」行も含む）。フリック：かなを直接指定。',
      helpKeys: 'キーボード：0–9、- か * で濁点、スペースで第一候補、Enter で確定。'
    },
    en: {
      htmlLang: 'en',
      title: 'Japanese 9-Key Input', name: 'Japanese 9-Key',
      loading: 'Loading dictionary…', words: n => `${n} words`, loadFailed: 'Could not load the dictionary: ',
      settings: 'Settings', copy: 'Copy', wipe: 'Clear text', forget: 'Reset learning',
      placeholder: 'Your text appears here…', more: 'Show all candidates',
      voiceTitle: 'How to type voiced kana, small kana and っ',
      voiceLong: 'Long-press the kana key (bottom right is Space)',
      voiceKey: 'Use the ゛゜小 key at bottom right (press after the kana)',
      phoneOrder: 'Phone digit order (1 2 3 on top)',
      holdTime: 'Long-press delay', ms: 'ms',
      approx: 'Fuzzy match: still suggest words when ゛ or っ is left out (marked ≈)',
      apk: 'Get Android app',
      send: 'Send', search: 'Search', go: 'Go', next: 'Next', done: 'Done',
      similarMark: '≈', similarTip: 'Fuzzy match: a missing ゛, small kana or っ was filled in',
      space: 'Space', select: 'Select', clear: 'Clear', dismiss: 'Dismiss', newline: 'Enter', confirm: 'OK',
      helpLong: 'Tap: plain kana. Long-press: voiced, semi-voiced and small kana (た includes っ, は includes ぱ). Flick: pick an exact kana. Long-press then flick: pick a voiced or small kana (wavy underline if two are possible).',
      helpKey: 'Tap: plain kana. For voiced, semi-voiced and small kana, press ゛゜小 after the kana (た row includes っ, は row includes ぱ). Flick: pick an exact kana.',
      helpKeys: 'Keyboard: 0–9, - or * for ゛, Space picks the first word, Enter confirms.'
    }
  };

  function detect(preferred, override) {
    const code = String(override || preferred || '').toLowerCase().split(/[-_]/)[0];
    return Object.prototype.hasOwnProperty.call(TEXT, code) ? code : 'ja';
  }

  root.I18N = { TEXT, detect };
})(typeof window !== 'undefined' ? window : globalThis);
