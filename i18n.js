// 界面文字：按浏览器首选语言选中文 / 日语 / 英语，其余一律日语。网址加 ?lang=zh|ja|en 可临时指定。
(function (root) {
  const TEXT = {
    zh: {
      htmlLang: 'zh-CN',
      title: '日语九键输入法', name: '日语九键',
      loading: '词库加载中…', words: n => `词条 ${n}`, loadFailed: '词库加载失败：',
      settings: '设置', copy: '复制', wipe: '清空文本', forget: '清除学习记录',
      placeholder: '在此输入…', more: '展开候选',
      layoutTitle: '键盘方式',
      layoutNine: '九键（一个假名按一次，靠预测）',
      layoutDouble: '双拼（辅音 + 元音，两键一个音，读音更准）',
      supplement: '补',
      helpDouble: '双拼：先按辅音键，再按键面提示的元音。补字键单按是 っ、ー，后面接元音就是单独的 あいうえお。ん 按两下 w。浊音可以不长按，由词库判断；长按辅音强制浊音。要确定具体假名，点左栏。',
      voiceTitle: '浊音、小假名、「っ」的输入方式',
      voiceLong: '长按假名键（右下角是空格）',
      voiceKey: '右下角「゛゜小」键（按完假名再按）',
      phoneOrder: '数字按手机顺序排列（1 2 3 在上排）',
      showCodes: '在读音右侧显示按过的数字',
      holdTime: '长按触发时间', ms: '毫秒',
      approx: '近似匹配：漏按浊点或「っ」时也给出候选（带「似」角标）',
      apk: '下载安卓版',
      send: '发送', search: '搜索', go: '前往', next: '下一项', done: '完成',
      similarMark: '似', similarTip: '近似匹配：补上了漏按的浊点、小假名或「っ」',
      space: '空格', select: '选定', clear: '重输', dismiss: '清除联想', newline: '换行', confirm: '确定',
      helpLong: '点按：清音。长按：浊音、半浊音、小假名（た键长按含 っ，は键长按含 ぱ）。要确定具体假名，点左栏。',
      helpKey: '点按：清音。浊音、半浊音、小假名：按完再按右下角「゛゜小」（た行含 っ，は行含 ぱ）。要确定具体假名，点左栏。',
      helpKeys: '电脑键盘：0–9（用小键盘输入时，主键盘数字键按序号选词；小键盘回车上首选词，长按后用小键盘按序号选词，小数点出符号，减号回退，加号展开候选、再按翻页，/ 切换平假名、片假名、数字，* 切换浊音和小假名），- 或 * 为浊点，空格选首词，回车确定。'
    },
    ja: {
      htmlLang: 'ja',
      title: '日本語テンキー入力', name: '日本語テンキー',
      loading: '辞書を読み込み中…', words: n => `${n} 語`, loadFailed: '辞書を読み込めませんでした：',
      settings: '設定', copy: 'コピー', wipe: '本文を消去', forget: '学習を消去',
      placeholder: 'ここに入力されます…', more: '候補をすべて表示',
      layoutTitle: '入力方式',
      layoutNine: 'テンキー（1 かな 1 タップ、予測で変換）',
      layoutDouble: '2 タップ（子音＋母音、読みが正確）',
      supplement: '補',
      helpDouble: '2 タップ：子音キーのあと、キーに表示される母音を押す。「補」は単独で「っ」「ー」、続けて母音を押すと「あいうえお」。「ん」は w を 2 回。濁音は長押ししなくても辞書で判断、子音を長押しすると濁音に固定。かなを確定するには左の列をタップ。',
      voiceTitle: '濁点・小文字・「っ」の入力方法',
      voiceLong: 'かなキーを長押し（右下は空白キー）',
      voiceKey: '右下の「゛゜小」キー（かなの後に押す）',
      phoneOrder: '数字を電話の並びにする（上段が 1 2 3）',
      showCodes: '読みの右に押した数字を表示',
      holdTime: '長押しの判定時間', ms: 'ミリ秒',
      approx: 'あいまい一致：濁点や「っ」を省いても候補を表示（「似」マーク付き）',
      apk: 'Android版をダウンロード',
      send: '送信', search: '検索', go: '移動', next: '次へ', done: '完了',
      similarMark: '似', similarTip: 'あいまい一致：省かれた濁点・小文字・「っ」を補いました',
      space: '空白', select: '選択', clear: 'クリア', dismiss: '閉じる', newline: '改行', confirm: '確定',
      helpLong: 'タップ：清音。長押し：濁音・半濁音・小文字（たキーは「っ」、はキーは「ぱ」行も含む）。かなを確定するには左の列をタップ。',
      helpKey: 'タップ：清音。濁音・半濁音・小文字はかなの後に右下の「゛゜小」（た行は「っ」、は行は「ぱ」行も含む）。かなを確定するには左の列をタップ。',
      helpKeys: 'キーボード：0–9（テンキーで入力中は、上段の数字キーで番号の候補を選択。テンキーの Enter で第一候補、長押しでテンキーの番号選択、小数点で記号、－ で 1 字削除、＋ で候補を展開・次のページ、／ でひら・カタ・数字の切替、＊ で濁点・小文字）、- か * で濁点、スペースで第一候補、Enter で確定。'
    },
    en: {
      htmlLang: 'en',
      title: 'Japanese 9-Key Input', name: 'Japanese 9-Key',
      loading: 'Loading dictionary…', words: n => `${n} words`, loadFailed: 'Could not load the dictionary: ',
      settings: 'Settings', copy: 'Copy', wipe: 'Clear text', forget: 'Reset learning',
      placeholder: 'Your text appears here…', more: 'Show all candidates',
      layoutTitle: 'Input method',
      layoutNine: 'Nine-key (one tap per kana, predicted)',
      layoutDouble: 'Two-key (consonant + vowel, more exact)',
      supplement: 'っ/a',
      helpDouble: 'Two-key: press a consonant, then the vowel shown on the keys. The っ/a key alone gives っ or ー; followed by a vowel it gives a plain あいうえお. ん is w twice. Voicing is worked out from the dictionary; long-press the consonant to force it. To fix the exact kana, tap it in the left column.',
      voiceTitle: 'How to type voiced kana, small kana and っ',
      voiceLong: 'Long-press the kana key (bottom right is Space)',
      voiceKey: 'Use the ゛゜小 key at bottom right (press after the kana)',
      phoneOrder: 'Phone digit order (1 2 3 on top)',
      showCodes: 'Show pressed digits beside the reading',
      holdTime: 'Long-press delay', ms: 'ms',
      approx: 'Fuzzy match: still suggest words when ゛ or っ is left out (marked ≈)',
      apk: 'Get Android app',
      send: 'Send', search: 'Search', go: 'Go', next: 'Next', done: 'Done',
      similarMark: '≈', similarTip: 'Fuzzy match: a missing ゛, small kana or っ was filled in',
      space: 'Space', select: 'Select', clear: 'Clear', dismiss: 'Dismiss', newline: 'Enter', confirm: 'OK',
      helpLong: 'Tap: plain kana. Long-press: voiced, semi-voiced and small kana (た includes っ, は includes ぱ). To fix the exact kana, tap it in the left column.',
      helpKey: 'Tap: plain kana. For voiced, semi-voiced and small kana, press ゛゜小 after the kana (た row includes っ, は row includes ぱ). To fix the exact kana, tap it in the left column.',
      helpKeys: 'Keyboard: 0–9 (when typing on the numpad, the top-row digits pick a numbered word; numpad Enter takes the first word, hold it to pick by number on the numpad, the decimal key shows symbols, minus deletes, plus expands the list and then pages through it, / switches hiragana, katakana and numbers, * toggles voiced and small kana), - or * for ゛, Space picks the first word, Enter confirms.'
    }
  };

  function detect(preferred, override) {
    const code = String(override || preferred || '').toLowerCase().split(/[-_]/)[0];
    return Object.prototype.hasOwnProperty.call(TEXT, code) ? code : 'ja';
  }

  root.I18N = { TEXT, detect };
})(typeof window !== 'undefined' ? window : globalThis);
