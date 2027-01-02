// ============================================================
// sprites.js - ドット絵スプライト生成エンジン（オフスクリーンキャッシュ＋DataURL出力）
// 外部画像ファイル不要・完全ドット絵（imageSmoothingEnabled = false）
// ============================================================
window.Sprites = (() => {
  const PAL = {
    '.': null,
    'k': '#181a21', // 黒アウトライン
    'w': '#f5f7fa', // 白
    'g': '#9aa4b5', // 銀灰
    'd': '#4c5566', // 濃灰
    's': '#f2c39d', // 肌色
    'S': '#d49a72', // 肌影
    'b': '#3b82d6', // 青
    'B': '#225299', // 濃青
    'c': '#63d2ff', // 水色・氷
    'C': '#2f8ab8', // 濃水色
    'e': '#3ec47d', // 緑・エメラルド
    'E': '#21784a', // 濃緑
    'l': '#8ae87b', // 黄緑
    'y': '#f5c747', // 金・黄
    'Y': '#b88318', // 濃金・アンバー
    'o': '#f08238', // オレンジ
    'r': '#e04f4f', // 赤
    'R': '#8f2424', // 濃赤
    'm': '#9c4ec9', // 魔導紫（敵・魔王アクセントのみ）
    'M': '#572475', // 濃紫
    'n': '#8f613b', // 茶
    'N': '#57361e', // 濃茶
    'p': '#f294b4', // ピンク
    't': '#5ce1c6', // ターコイズ
    'v': '#d6c194', // 羊皮紙・骨
    'V': '#9e885d'  // 濃骨
  };

  // スプライト定義（文字列配列 → 1文字1ピクセル）
  const RAW = {
    // ===== 勇者 (16x16) =====
    hero_1: [
      '......kkkk......',
      '.....kyyyyk.....',
      '....kykYYkyk....',
      '....ksskkssk....',
      '....kskssskk....',
      '....kssssssk....',
      '...rrkkkkkkrr...',
      '..rrrkbbbbkrrr..',
      '..rrkbbwbbbkrr..',
      '...kbbkyybbbk...',
      '...ksskkkkssk...',
      '....kBB..BBk....',
      '...kBBk..kBBk...',
      '...kNNk...kNNk..',
      '....kk.....kk...',
      '................'
    ],
    hero_2: [
      '......kkkk......',
      '.....kyyyyk.....',
      '....kykYYkyk....',
      '....ksskkssk....',
      '....kskssskk....',
      '....kssssssk....',
      '..rrrkkkkkkrrr..',
      '.rrrkbbbbbkrrr..',
      '..rrkbbwbbbkrr..',
      '...kbbkyybbbk...',
      '...ksskkkkssk...',
      '....kBB..BBk....',
      '..kBBk....kBBk..',
      '..kNNk.....kNNk.',
      '...kk.......kk..',
      '................'
    ],
    hero_atk: [
      '.......kkkk.....',
      '......kyyyyk....',
      '.....kykYYkyk...',
      '.....ksskkssk...',
      '.....kskssskk...',
      '.....kssssssk...',
      '..rrrrkkkkkkww..',
      '.rrrrkbbbbbkwww.',
      '..rrkbbwbbbkw...',
      '...kbbkyybbk....',
      '...ksskkkkk.....',
      '....kBB..kBBk...',
      '...kBBk...kNNk..',
      '...kNNk....kk...',
      '....kk..........',
      '................'
    ],

    // ===== 投擲ソード / 武器アイコン (12x12) =====
    wp_wood: [
      '.........kk.',
      '........knn.',
      '.......knnk.',
      '......knnk..',
      '.....knnk...',
      '..k.knnk....',
      '..kknnk.....',
      '...kNk......',
      '..kNkk......',
      '.kNk........',
      '.kk.........',
      '............'
    ],
    wp_iron: [
      '.........kkk',
      '........kwwk',
      '.......kwgk.',
      '......kwgk..',
      '.....kwgk...',
      '..k.kwgk....',
      '..kkwgk.....',
      '...kYk......',
      '..kNkk......',
      '.kNk........',
      '.kk.........',
      '............'
    ],
    wp_bronze: [
      '.........kkk',
      '........koyk',
      '.......koNk.',
      '......koNk..',
      '.....koNk...',
      '..k.koNk....',
      '..kkoNk.....',
      '...kYk......',
      '..kNkk......',
      '.kNk........',
      '.kk.........',
      '............'
    ],
    wp_silver: [
      '........kkkk',
      '.......kwwwk',
      '......kwgwk.',
      '.....kwgwk..',
      '....kwgwk...',
      '..k.kggk....',
      '..kkggk.....',
      '...kck......',
      '..kBkk......',
      '.kBk........',
      '.kk.........',
      '............'
    ],
    wp_ice: [
      '........kkkk',
      '.......kcwwk',
      '......kcCwk.',
      '.....kcCwk..',
      '....kcCwk...',
      '.kk.kCCk....',
      '..kkcCk.....',
      '...kck......',
      '..kBkk......',
      '.kCk........',
      '.kk.........',
      '............'
    ],
    wp_wind: [
      '........kkkk',
      '.......klewk',
      '......klEwk.',
      '.....klEwk..',
      '....klEwk...',
      '.kk.kEEk....',
      '..kklEk.....',
      '...kyk......',
      '..kEkk......',
      '.kEk........',
      '.kk.........',
      '............'
    ],
    wp_flame: [
      '........kkkk',
      '.......koyrk',
      '......koyRk.',
      '.....koyRk..',
      '....koyRk...',
      '.kk.koRk....',
      '..kkyRk.....',
      '...kRk......',
      '..kYkk......',
      '.kRk........',
      '.kk.........',
      '............'
    ],
    wp_thunder: [
      '........kkkk',
      '.......kwywk',
      '......kwYyk.',
      '.....kwYyk..',
      '....kYyYk...',
      '.kk.kYYk....',
      '..kkyYk.....',
      '...kck......',
      '..kYkk......',
      '.kYk........',
      '.kk.........',
      '............'
    ],
    wp_holy: [
      '.......kkkkk',
      '......kwyywk',
      '.....kwcwyk.',
      '....kwcwyk..',
      '...kwywyk...',
      '.kkkcyyk....',
      '..kkyyk.....',
      '...kyk......',
      '..kwkk......',
      '.kYk........',
      '.kk.........',
      '............'
    ],
    wp_star: [
      '.......kkkkk',
      '......kywwyk',
      '.....krwyck.',
      '....kcwywk..',
      '...kwyyrk...',
      '.kkkcyyk....',
      '..kkyrk.....',
      '...kwk......',
      '..kYkk......',
      '.kyk........',
      '.kk.........',
      '............'
    ],

    // ===== 防具 (12x12) =====
    ar_cloth: [
      '...kk..kk...',
      '..keekkeek..',
      '.keeekeeeek.',
      '.keeeyeeeek.',
      '..keeeeeeek.',
      '..keEEEEeek.',
      '..keeeeeek..',
      '..keeeeeeek.',
      '..kNNNNNNk..',
      '...keeeeek..',
      '...kkkkkk...',
      '............'
    ],
    ar_leather: [
      '...kk..kk...',
      '..knnkknnk..',
      '.knnnknnnnk.',
      '.knnnynnnnk.',
      '..knNNNNnk..',
      '..knnnnnnk..',
      '..knNNNNnk..',
      '..knnnnnnk..',
      '..kYYYYYYk..',
      '...knnnnk...',
      '...kkkkkk...',
      '............'
    ],
    ar_chain: [
      '...kk..kk...',
      '..kggkkggk..',
      '.kggwgwgggk.',
      '.kgdgwdwggk.',
      '..kgdggdgk..',
      '..kggdgwgk..',
      '..kgdggdgk..',
      '..kggdgggk..',
      '..kdddddgk..',
      '...kggggk...',
      '...kkkkkk...',
      '............'
    ],
    ar_iron: [
      '...kk..kk...',
      '..kwwkkwwk..',
      '.kggwggwggk.',
      '.kgwgwwgwgk.',
      '..kgwwwwgk..',
      '..kgdggdgk..',
      '..kggggggk..',
      '..kggddggk..',
      '..kYddddYk..',
      '...kggggk...',
      '...kkkkkk...',
      '............'
    ],
    ar_ice: [
      '...kk..kk...',
      '..kcckkcck..',
      '.kccwccwcck.',
      '.kcwcwwcwck.',
      '..kcCCCCck..',
      '..kccwwcck..',
      '..kCcCCcCk..',
      '..kcccccck..',
      '..kwBBBBwk..',
      '...kcccck...',
      '...kkkkkk...',
      '............'
    ],
    ar_jade: [
      '...kk..kk...',
      '..keekkeeK..',
      '.keelwleek..',
      '.keewyweek..',
      '..keEEEEek..',
      '..keelleek..',
      '..keEEEEek..',
      '..keeeeeek..',
      '..kyyyyyyk..',
      '...keeeek...',
      '...kkkkkk...',
      '............'
    ],
    ar_flame: [
      '...kk..kk...',
      '..krrkkrrk..',
      '.krroyorrkk.',
      '.kroywyrork.',
      '..krRRRRrk..',
      '..krrYYrrk..',
      '..krRRRRrk..',
      '..krroorrk..',
      '..kyYYYYyk..',
      '...krrrrk...',
      '...kkkkkk...',
      '............'
    ],
    ar_gilded: [
      '...kk..kk...',
      '..kyykkyyk..',
      '.kyywyywyyk.',
      '.kywywwywyk.',
      '..kyYYYYyk..',
      '..kyyccyyk..',
      '..kyYYYYyk..',
      '..kyyyyyyk..',
      '..kwYYYYwk..',
      '...kyyyyk...',
      '...kkkkkk...',
      '............'
    ],
    ar_aegis: [
      '..kkk..kkk..',
      '.kwyykkyywk.',
      '.kyycwwcyyk.',
      '.kwcyyyycwk.',
      '..kyrwwryk..',
      '..kwwyywwk..',
      '..kyYwwYyk..',
      '..kwyccywk..',
      '..kYYYYYYk..',
      '...kyyyyk...',
      '...kkkkkk...',
      '............'
    ],

    // ===== 装飾 (12x12) =====
    ac_ring: [
      '............',
      '....kkkk....',
      '...koyyok...',
      '..kok..kok..',
      '..ko....ok..',
      '..ko....ok..',
      '..kN....Nk..',
      '...kN..Nk...',
      '....kkkk....',
      '............',
      '............',
      '............'
    ],
    ac_badge: [
      '............',
      '....kkkk....',
      '...keeeeK...',
      '..keewweek..',
      '..kewyywek..',
      '..kewyywek..',
      '..keewweek..',
      '...kEEEEk...',
      '....krrk....',
      '...krrrrk...',
      '....k..k....',
      '............'
    ],
    ac_clover: [
      '...kk..kk...',
      '..keekkeek..',
      '..keelleek..',
      '.kkeelleekk.',
      'keelkyylkeek',
      'kEEekEEkEEek',
      '.kk.kEEk.kk.',
      '....kEEk....',
      '.....kEk....',
      '......kk....',
      '............',
      '............'
    ],
    ac_feather: [
      '.......kkk..',
      '......kcwk..',
      '.....kcwwk..',
      '....kccwk...',
      '...kccCk....',
      '..kcCCk.....',
      '.kCCwk......',
      '..kCk.......',
      '.kNk........',
      '.kk.........',
      '............',
      '............'
    ],
    ac_sapph: [
      '..kk....kk..',
      '..k.kkkk.k..',
      '...k.kk.k...',
      '....kcck....',
      '...kcwwck...',
      '..kcwccwck..',
      '..kccCCcck..',
      '...kBCCBk...',
      '....kBBk....',
      '.....kk.....',
      '............',
      '............'
    ],
    ac_hour: [
      '..kkkkkkkk..',
      '..kYYYYYYk..',
      '...kwccwk...',
      '....kyyk....',
      '.....yk.....',
      '....kyyk....',
      '...kcyyck...',
      '...kyyyyk...',
      '..kYYYYYYk..',
      '..kkkkkkkk..',
      '............',
      '............'
    ],
    ac_crown: [
      '............',
      '..k..kk..k..',
      '.kykkyykkyk.',
      '.kyykyykyyk.',
      '.kyyryyryyk.',
      '.kyycwwcyyk.',
      '.kyyyyyyyyk.',
      '.kYYYYYYYYk.',
      '..kkkkkkkk..',
      '............',
      '............',
      '............'
    ],
    ac_phoenix: [
      '.kk..kk..kk.',
      'krrkkoykkrrk',
      'koykoyykoyok',
      '.koyyyyyyok.',
      '..koywwyok..',
      '...kRyyRk...',
      '..krkYYkrk..',
      '.krk.kk.krk.',
      '.kk......kk.',
      '............',
      '............',
      '............'
    ],
    ac_chronos: [
      '...kkkkkk...',
      '..kyyccyyk..',
      '.kycwwwwcyk.',
      '.kywkwkwcyk.',
      '.kywkkkwcyk.',
      '.kywckwccyk.',
      '.kywcwwccyk.',
      '.kyyccrryyk.',
      '..kYYYYYYk..',
      '...kkkkkk...',
      '............',
      '............'
    ],

    // ===== スキルアイコン (12x12) =====
    sk_slash: [
      '.........kk.',
      '........kwwk',
      '.......kwwk.',
      '......kwgk..',
      '..k..kwgk...',
      '..kkwggk....',
      '...kwwk.....',
      '..kwck......',
      '.kcck.......',
      '.kk.........',
      '............',
      '............'
    ],
    sk_heal: [
      '....kkkk....',
      '....keek....',
      '.kkkelllkkk.',
      '.kellllleek.',
      '.keelwleEEK.',
      '.kEEEwEEEek.',
      '.kkkeeeeKkk.',
      '....kEEk....',
      '....kkkk....',
      '............',
      '............',
      '............'
    ],
    sk_stone: [
      '.....kk.....',
      '....kggk....',
      '...kngngk...',
      '..kndnngnk..',
      '..kngNNngk..',
      '.kNdnNNndNk.',
      '.kNNnNNnNNk.',
      '..kNNNNNNk..',
      '...kkkkkk...',
      '............',
      '............',
      '............'
    ],
    sk_haste: [
      '.....kkk....',
      '....kyyk....',
      '...kywyk....',
      '..kyykkkk...',
      '..kkkkyyk...',
      '....kyyk....',
      '...kyyk.....',
      '..kyok......',
      '..kork......',
      '..kk........',
      '............',
      '............'
    ],
    sk_ice: [
      '.....kk.....',
      '....kwwk....',
      '...kcwwck...',
      '..kccwwcck..',
      '..kcCwwCck..',
      '..kcCccCck..',
      '.kkcCCCCckk.',
      '..kcBBBBck..',
      '...kBBBBk...',
      '....kkkk....',
      '............',
      '............'
    ],
    sk_coin: [
      '....kkkk....',
      '..kkyyyyk...',
      '.kyywyyyyk..',
      '.kywYyyYyk..',
      '.kyyYyyYyk..',
      '.kyyYyyYyk..',
      '.kYyyYYyYk..',
      '..kYYYYYk...',
      '...kkkkk....',
      '............',
      '............',
      '............'
    ],
    sk_thunder: [
      '......kkk...',
      '.....kyyk...',
      '....kywk....',
      '...kywyk....',
      '..kywwykkk..',
      '..kkkkwwyk..',
      '.....kyyk...',
      '....kyyk....',
      '...kyok.....',
      '..koyk......',
      '..kk........',
      '............'
    ],
    sk_flame: [
      '.....kk.....',
      '....kork....',
      '...koyok....',
      '..koywyok...',
      '.kroywyor...',
      '.kroyyyork..',
      '.krooyyrok..',
      '..krRRRRk...',
      '...kkkkk....',
      '............',
      '............',
      '............'
    ],
    sk_sanct: [
      '....kkkk....',
      '...kywyyk...',
      '..kywccwyk..',
      '.kewcwwcwek.',
      '.kewcwwcwek.',
      '.keeywwyeek.',
      '..kEeyyeEk..',
      '...kEEEEk...',
      '....kkkk....',
      '............',
      '............',
      '............'
    ],
    sk_star: [
      '.....kk.....',
      '....kyyk....',
      '..k.kwyk.k..',
      '.kykkyykkyk.',
      '..koywyyok..',
      '...koyyok...',
      '..krkyykrr..',
      '.krk.kk.krk.',
      '.kk......kk.',
      '............',
      '............',
      '............'
    ],
    sk_nova: [
      '..k..kk..k..',
      '.kYkkwwkkYk.',
      '..kwyyyywk..',
      'kkwyrwwrywk.',
      'kwyywccwyywk',
      'kkwyrwwrywk.',
      '..kwyyyywk..',
      '.kYkkwwkkYk.',
      '..k..kk..k..',
      '............',
      '............',
      '............'
    ],

    // ===== 仲間 (14x14) =====
    cp_slime: [
      '..............',
      '..............',
      '..............',
      '..............',
      '.....kkkk.....',
      '...kkcccckk...',
      '..kcwcccccck..',
      '..kcckcckcck..',
      '.kcckccckccck.',
      '.kccCcppCccck.',
      '.kCCccccccCCk.',
      '..kkCCCCCCkk..',
      '....kkkkkk....',
      '..............'
    ],
    cp_dog: [
      '..............',
      '..............',
      '..kk....kk....',
      '.koookkkook...',
      '.kosssooosok..',
      '.kskossokskk..',
      '..kssksskkk...',
      '...kssssskk...',
      '..kooooossok..',
      '..kooNNoooook.',
      '..koNk..kNok..',
      '..kkk....kkk..',
      '..............',
      '..............'
    ],
    cp_archer: [
      '.....kkkk.....',
      '....keeeek....',
      '...kellelkk...',
      '...kesssssk...',
      '...kskskssk...',
      '...kssssssk...',
      '..keeeEEeekk..',
      '..keeekkeekk..',
      '..knneEEEkNk..',
      '...kEE..EEk...',
      '...kNN..kNNk..',
      '...kk....kk...',
      '..............',
      '..............'
    ],
    cp_mage: [
      '.....kkkk.....',
      '....kBBBBk....',
      '...kBbyybBk...',
      '..kBBBBBBBBk..',
      '...kssssssk...',
      '...kskskssk...',
      '...kssssssk...',
      '..kbbbbbbbyk..',
      '..kbbBBbbbyk..',
      '...kBBBBBBk...',
      '...kNN..kNNk..',
      '...kk....kk...',
      '..............',
      '..............'
    ],
    cp_knight: [
      '....kkkkkk....',
      '...kggggggk...',
      '..kgwwwwwwgk..',
      '..kggkkkkggk..',
      '..kgksssskgk..',
      '...kggggggk...',
      '..kbggggggbk..',
      '.kbbgwwwwgbbk.',
      '.kBBgYYYYgBBk.',
      '..kBBggggBBk..',
      '...kgg..ggk...',
      '...kdd..ddk...',
      '..............',
      '..............'
    ],
    cp_fairy: [
      '..............',
      '..kk..kk..kk..',
      '.kcckkyykcck..',
      '.kcwkesskck...',
      '..kkskskskk...',
      '...ksssssk....',
      '..kppplpppk...',
      '.kpwwlplwwpk..',
      '..kppEEEppk...',
      '...kE...Ek....',
      '...kk...kk....',
      '..............',
      '..............',
      '..............'
    ],
    cp_cat: [
      '..k......k....',
      '.kdk.kk.kdk...',
      '.kddkddkddk...',
      '..kdddddydk...',
      '..kdydkdyyk...',
      '..kddpdddkk...',
      '..krRRRRrrk...',
      '.krrdddddrrk..',
      '..kdddddddNk..',
      '...kdd..ddk...',
      '...kkk..kkk...',
      '..............',
      '..............',
      '..............'
    ],
    cp_golem: [
      '...kkkkkkkk...',
      '..kggggggggk..',
      '.kgddgddgddgk.',
      '.kgkcyyyckggk.',
      '.kgdggggggdgk.',
      'kkggggggggggkk',
      'kdgddggddggdgk',
      'kddgddddgdgddk',
      '.kkdggggggdkk.',
      '..kggk..kggk..',
      '..kddk..kddk..',
      '..kkkk..kkkk..',
      '..............',
      '..............'
    ],
    cp_dragon: [
      '..kk....kk....',
      '.kyyk..krrk...',
      '..krrkkrrrk...',
      '.krrkrrkrrk...',
      '.krrkwwkrrok..',
      '..krroorrrk...',
      '.koyyrrRRRRk..',
      'koykRRRRRRRrk.',
      '.kkkRRyyyyRRk.',
      '...kRRk..kRRk.',
      '...kyyk..kyyk.',
      '...kkk....kkk.',
      '..............',
      '..............'
    ],
    cp_phoenix: [
      '.kk..kkk..kk..',
      'krrkoyyyokrrk.',
      'koykoywyokoyk.',
      'kooyykckyyook.',
      '.kkoyyyyyokk..',
      '..krRyyyyRrk..',
      '.krrRyyyyRrrk.',
      '.kRR.kYYk.RRk.',
      '..kk..kk..kk..',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............'
    ],
    cp_valkyrie: [
      '..kk.kkkk.kk..',
      '.kwwkyyyykwwk.',
      '.kwwksssskwwk.',
      '.kcwkskskkwck.',
      '..kcksssskck..',
      '..kwwyyyywwk..',
      '.kwwybwwbywwk.',
      '..kwyYYYYywk..',
      '...kBBBBBBk...',
      '...kww..wwk...',
      '...kyy..kyyk..',
      '...kkk..kkk...',
      '..............',
      '..............'
    ],

    // ===== 通常敵 (14x14) =====
    en_slime: [
      '..............',
      '..............',
      '..............',
      '..............',
      '.....kkkk.....',
      '...kkeeeekk...',
      '..kelleeellek.',
      '..keekeeekek..',
      '.keekeeeekeek.',
      '.keeEeeeeEeek.',
      '.kEEeeeeeeEEk.',
      '..kkEEEEEEkk..',
      '....kkkkkk....',
      '..............'
    ],
    en_bat: [
      '..............',
      '..............',
      'kk..........kk',
      'kMk.kk..kk.kMk',
      'kmMkmmkkmmkMmk',
      'kmmkmmmmmkmMmk',
      '.kMkmkrmkrmMk.',
      '..kkmmwwmmkk..',
      '...kMMMMMMk...',
      '....kk..kk....',
      '..............',
      '..............',
      '..............',
      '..............'
    ],
    en_goblin: [
      '..............',
      '..k..kkkk..k..',
      '.kekkeEEEkkek.',
      '..keeeeeeeeek.',
      '..kekryyrkek..',
      '..keeeeeeeeek.',
      '..keekwwkeek..',
      '...knNNNNnk...',
      '..knnnnnnnnk..',
      '..keEnnnEek...',
      '...kEE..EEk...',
      '...kNN..kNNk..',
      '...kk....kk...',
      '..............'
    ],
    en_shroom: [
      '....kkkkkk....',
      '..kkrrrrrrkk..',
      '.krrwwrrwwrrk.',
      '.krrrrrrrrrrk.',
      '.krwrrRrrrwrk.',
      '.kRRRRRRRRRRk.',
      '..kkvvvvvvkk..',
      '...kvkvvkvk...',
      '...kvvvvvvk...',
      '...kvVVVVvk...',
      '...kVV..VVk...',
      '....kk..kk....',
      '..............',
      '..............'
    ],
    en_skeleton: [
      '....kkkkkk....',
      '...kvvvvvvk...',
      '..kvvvvvvvvk..',
      '..kvkkrkkvkk..',
      '..kvvvvvvvvk..',
      '...kvkVkvkk...',
      '....kVVVVk....',
      '..kkvvkkvvkk..',
      '..kdkvVVkvdk..',
      '...kkvvvvkk...',
      '...kvv..vvk...',
      '...kVV..VVk...',
      '...kk....kk...',
      '..............'
    ],
    en_wolf: [
      '..............',
      '..kk....kk....',
      '.kddk..kddk...',
      '.kddddddddk...',
      '.kdrrddrrddk..',
      '.kdddwwdddddk.',
      '..kdddddddddk.',
      '.kdddddddddk..',
      '.kdddkkkdddk..',
      '.kddk...kddk..',
      '.kkk.....kkk..',
      '..............',
      '..............',
      '..............'
    ],
    en_wizard: [
      '.....kkkk.....',
      '....kMMMMk....',
      '...kMmmymMk...',
      '..kMMMMMMMMk..',
      '..keeeeeeeeek.',
      '..kekryyrkek..',
      '..keeeeeeeeek.',
      '..kmmMMMMmmk..',
      '..kmmYYYYmmk..',
      '...kMMMMMMk...',
      '...kNN..kNNk..',
      '...kk....kk...',
      '..............',
      '..............'
    ],
    en_knight: [
      '...kkkkkkkk...',
      '..kddddddddk..',
      '.kddgkkkkggdk.',
      '.kddkrrkrrkdk.',
      '.kddddddddgdk.',
      '..kRRddddRRk..',
      '.kRRddddddRRk.',
      '.kRddggggddRk.',
      '..kddddddddk..',
      '..kddk..kddk..',
      '..kddk..kddk..',
      '..kkkk..kkkk..',
      '..............',
      '..............'
    ],
    en_golem: [
      '..kkkkkkkkkk..',
      '.kggddddddggk.',
      'kdgddgddgddgdk',
      'kdgkoryyrokgdk',
      'kdgddddddddgdk',
      'kggdggggggdggk',
      'kdddgddddgdddk',
      '.kkdggggggdkk.',
      '..kddk..kddk..',
      '..kddk..kddk..',
      '..kkkk..kkkk..',
      '..............',
      '..............',
      '..............'
    ],

    // ===== 魔王 (20x20 大ボス！) =====
    bs_sloth: [
      '..kkk..........kkk..',
      '.kyyyk..kkkk..kyyyk.',
      '.kyYYkkmMMMMmkkYYyk.',
      '..kkmmMmmmmmmMmmkk..',
      '..kmMmmmmmmmmmmMmk..',
      '..kmMmkrrkkmrrkMmk..',
      '..kmMmmmmmmmmmMmk...',
      '..kmMmkkwwwwkkmMmk..',
      '...kMMmMMMMMMmMMk...',
      '.kkRRRRRRRRRRRRRRkk.',
      'kRRmMmmmmmmmmmmMmRRk',
      'kRrmMmmYYYYYYmmMmrrk',
      'kRrmMmmmmmmmmmmMmrrk',
      '.kkmMMMMkkkkMMMMmkk.',
      '...kMMMMk..kMMMMk...',
      '..kmMMMMk..kMMMMmk..',
      '..kRRRRRk..kRRRRRk..',
      '..kkkkkkk..kkkkkkk..',
      '....................',
      '....................'
    ],
    bs_scroll: [
      '.kkk............kkk.',
      'kcccK..kkkkkk..kccck',
      '.kCCkkBBBBBBBBkkCCk.',
      '..kkBBbccccccbBBkk..',
      '..kBBbkwwkkwwkbBBk..',
      '..kBBbkrrkkrrkbBBk..',
      '..kBBbccccccccbBBk..',
      '..kBBbkwwwwwwkbBBk..',
      '..kccBBBBBBBBBBcck..',
      '.kBBccCCCCCCCCccBBk.',
      'kBBcckBBBBBBBBkccBBk',
      'kBBk.kbbYYYYbbk.kBBk',
      'kBBk.kBBBBBBBBk.kBBk',
      '.kk..kBBkkkkBBk..kk.',
      '.....kBBk..kBBk.....',
      '....kcccK..kcccK....',
      '....kBBBk..kBBBk....',
      '....kkkkk..kkkkk....',
      '....................',
      '....................'
    ],
    bs_noise: [
      'k...k..kkkkkk..k...k',
      'ky.kykkRRRRRRkkyk.yk',
      '.kyykRrrrrrrrrRkyyk.',
      '..kkRrrkkrrkkrrRkk..',
      '..kRrrkyykkrykrRrk..',
      '..kRrrrRrrrrRrrRrk..',
      '..kRrrkwwkkwwkrRrk..',
      '.koyRrrkkkkkkrRryok.',
      'koykRRRRRRRRRRRRkyok',
      '.kkRrooyyyyyyoorRkk.',
      '..kRrrRRRRRRRRrrRk..',
      '..kRrrRrrrrrrRrrRk..',
      '...kRRRkkkkkkRRRk...',
      '...kRRRk....kRRRk...',
      '..koyyrk....kryyok..',
      '..kRRRRk....kRRRRk..',
      '..kkkkkk....kkkkkk..',
      '....................',
      '....................',
      '....................'
    ],
    bs_dead: [
      '....kkk......kkk....',
      '...kdddkkkkkkdddk...',
      '..kddddgvvvvgddddk..',
      '.kddddkvvvvvvkddddk.',
      '.kddddkvrrkvrvddddk.',
      '.kddddkvvvvvvkddddk.',
      '..kdddkvkkkkvkdddk..',
      '...kddkVVVVVVkddk...',
      '.kkRRRRRRRRRRRRRRkk.',
      'kRRddddkyyyykkdddRRk',
      'kRdddddkywwykddddRRk',
      'kRdddddkYYYYkddddRRk',
      '.kkddddRRRRRRddddkk.',
      '..kddddk....kddddk..',
      '..kRRddk....kddRRk..',
      '..kddddk....kddddk..',
      '..kkkkkk....kkkkkk..',
      '....................',
      '....................',
      '....................'
    ],
    bs_chaos: [
      'kk..kk.kkkkkk.kk..kk',
      'kMkkMykyyyyyykymkkmk',
      '.kMMMkyRRRRRRykMMMk.',
      '..kMMkRrrMMrrRkMMk..',
      '..kMMkRkykkykRkMMk..',
      '.kMMMkrRwwwwRrkMMMk.',
      'kMMRkRRRRRRRRRRkRMMk',
      'kMRkRrooyyyyooorRkMk',
      '.kkkRrrMccccMrrRkkk.',
      '..kMMrrMccccMrrMMk..',
      '..kMMrrRRRRRRrrMMk..',
      '...kMMMkYYYYkMMMk...',
      '...kMMMk.kk.kMMMk...',
      '..kRRMMk....kMMRRk..',
      '..kMMMMk....kMMMMk..',
      '..kkkkkk....kkkkkk..',
      '....................',
      '....................',
      '....................',
      '....................'
    ],
    bs_eternal: [
      '.kk..kkk.kk.kkk..kk.',
      'kyykkwwwkyykwwwkkyyk',
      '.kyykwwcyyyycwwkyyk.',
      '..kkywwckrrkcwwyk...',
      '..kMMcccyyyycMMk....',
      '.kMMMcckwwwwkccMMMk.',
      'kMMMMccRRRRRRccMMMMk',
      'kMMkkccRRRRRRcckkMMk',
      'kMMk.kkyyyyyykk.kMMk',
      '.kk..kMMYYYYMMk..kk.',
      '.....kMMcyycMMk.....',
      '....kMMMccccMMMk....',
      '....kMMMk..kMMMk....',
      '...kyyMMk..kMMyyk...',
      '...kMMMMk..kMMMMk...',
      '...kkkkkk..kkkkkk...',
      '....................',
      '....................',
      '....................',
      '....................'
    ],

    // ===== UI & オブジェクト =====
    coin: [
      '...kkkk...',
      '.kkyyyyk..',
      'kyywyyyyk.',
      'kywYyyYyk.',
      'kyyYyyYyk.',
      'kyyYyyYyk.',
      'kYyyYYyYk.',
      '.kYYYYYk..',
      '..kkkkk...',
      '..........'
    ],
    key: [
      '....kkkk..',
      '...kyyyyk.',
      '...kykkyk.',
      '...kyyyyk.',
      '....kYYk..',
      '....kYYk..',
      '...kkYYk..',
      '...kYYkk..',
      '...kYYk...',
      '....kk....'
    ],
    chest_closed: [
      '............',
      '..kkkkkkkk..',
      '.knnnYYnnnk.',
      '.kYYYYYYYYk.',
      '.knnnwwnnnk.',
      '.kYkkYYkkYk.',
      '.knNkkkkNnk.',
      '.kYYYYYYYYk.',
      '.kNNNNNNNNk.',
      '..kkkkkkkk..',
      '............',
      '............'
    ],
    chest_open: [
      '..kkkkkkkk..',
      '.knnnnnnnnk.',
      '.kYYYYYYYYk.',
      '.kwwyyyywwk.',
      'kyyywwwwyyyk',
      '.kYYYYYYYYk.',
      '.knnYYYYnnk.',
      '.kYkkwwkkYk.',
      '.knNkkkkNnk.',
      '.kYYYYYYYYk.',
      '.kNNNNNNNNk.',
      '..kkkkkkkk..'
    ],
    trophy_bronze: [
      '..kkkkkkkk..',
      '.kknoooookk.',
      'kokonoooooko',
      '.kknooonnkk.',
      '..knNNNNnk..',
      '...knNNnk...',
      '....kNNk....',
      '...knnnnk...',
      '..kNNNNNNk..',
      '..kkkkkkkk..',
      '............',
      '............'
    ],
    trophy_silver: [
      '..kkkkkkkk..',
      '.kkwwwwggkk.',
      'kgwgwggggwgk',
      '.kkggwwggkk.',
      '..kgddddgk..',
      '...kgddgk...',
      '....kddk....',
      '...kggggk...',
      '..kddddddk..',
      '..kkkkkkkk..',
      '............',
      '............'
    ],
    trophy_gold: [
      '..kkkkkkkk..',
      '.kkwyyyyykk.',
      'kywyywyyywyk',
      '.kkyyYYyykk.',
      '..kyYYYYyk..',
      '...kyYYyk...',
      '....kYYk....',
      '...kyyyyk...',
      '..kYYYYYYk..',
      '..kkkkkkkk..',
      '............',
      '............'
    ],
    trophy_crown: [
      '..k..kk..k..',
      '.kykkyykkyk.',
      '.kkyyryykky.',
      '.kkyyyyyykk.',
      'kywyywyyywyk',
      '.kkyyYYyykk.',
      '..kyYYYYyk..',
      '...kyYYyk...',
      '...kyyyyk...',
      '..kYYYYYYk..',
      '..kkkkkkkk..',
      '............'
    ],
    icon_sword: [
      '.......kk.',
      '......kwwk',
      '.....kwgk.',
      '....kwgk..',
      '.k.kwgk...',
      '.kkwgk....',
      '..kYk.....',
      '.kNk......',
      '.kk.......',
      '..........'
    ],
    icon_heart: [
      '.kk..kk...',
      'krrkkrrk..',
      'krwrrwrrk.',
      'krrrrrrrk.',
      '.krrrrrk..',
      '..kRRRk...',
      '...kRk....',
      '....k.....',
      '..........',
      '..........'
    ],
    icon_potion: [
      '...kkkk...',
      '...kNNk...',
      '....kk....',
      '...kwwk...',
      '..kweewk..',
      '.keelleek.',
      '.keEEEEek.',
      '..keeeeK..',
      '...kkkk...',
      '..........'
    ],
    icon_boot: [
      '..kkkk....',
      '..kcck....',
      '..kcck....',
      '..kcckk...',
      '..kcccckk.',
      '.kccwcccck',
      '.kBBBBBBBk',
      '..kkkkkkk.',
      '..........',
      '..........'
    ],
    icon_target: [
      '..kkkkkk..',
      '.krrrrrrk.',
      'krwwwwwwrk',
      'krwrrrrwrk',
      'krwrwwrwrk',
      'krwrrrrwrk',
      'krwwwwwwrk',
      '.krrrrrrk.',
      '..kkkkkk..',
      '..........'
    ],
    icon_spark: [
      '....kk....',
      '...kyyk...',
      '..kywwyk..',
      'kkywwwwykk',
      'kywwyywwyk',
      'kkywwwwykk',
      '..kywwyk..',
      '...kyyk...',
      '....kk....',
      '..........'
    ],
    icon_twin: [
      '...k...k..',
      '..kwk.kwk.',
      '..kwk.kwk.',
      '..kck.kck.',
      '.kckkkckk.',
      '..kYk.kYk.',
      '..kkk.kkk.',
      '..........',
      '..........',
      '..........'
    ],
    icon_triple: [
      '.k..k..k..',
      'kwk.wk.wk.',
      'kck.ck.ck.',
      'kck.ck.ck.',
      'kYk.Yk.Yk.',
      'kkk.kk.kk.',
      '..........',
      '..........',
      '..........',
      '..........'
    ]
  };

  // ===== 16-bit 高精細レンダリングエンジン（Scale2x/EPX + 立体シェーディング + カラー縁取り） =====
  const canvasCache = new Map();
  const dataUrlCache = new Map();

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToCss(r, g, b, a = 255) {
    return a >= 255
      ? `rgb(${Math.max(0, Math.min(255, r | 0))},${Math.max(0, Math.min(255, g | 0))},${Math.max(0, Math.min(255, b | 0))})`
      : `rgba(${Math.max(0, Math.min(255, r | 0))},${Math.max(0, Math.min(255, g | 0))},${Math.max(0, Math.min(255, b | 0))},${(a / 255).toFixed(2)})`;
  }

  function shadeColor(hex, factor) {
    const [r, g, b] = hexToRgb(hex);
    if (factor >= 1) {
      const t = Math.min(1, factor - 1);
      return rgbToCss(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t);
    }
    return rgbToCss(r * factor, g * factor, b * factor);
  }

  function isOutlineChar(ch) {
    return ch === 'k' || ch === 'K';
  }

  function build16BitCanvas(rows, flipX = false) {
    const h = rows.length;
    const w = rows[0].length;

    // 1. 元のグリッドを文字配列に展開（反転対応）
    const grid = [];
    for (let y = 0; y < h; y++) {
      const srcRow = rows[y];
      const r = [];
      for (let x = 0; x < w; x++) {
        const rawCh = srcRow[flipX ? w - 1 - x : x] || '.';
        r.push(rawCh === 'K' ? 'k' : rawCh);
      }
      grid.push(r);
    }

    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? '.' : grid[y][x];
    const has = (ch) => Boolean(PAL[ch]);

    // 2. 16-bit用 Scale2x (EPX) で 2倍解像度へ滑らか補間
    const outW = w * 2;
    const outH = h * 2;
    const up = Array.from({ length: outH }, () => Array(outW).fill('.'));

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const P = at(x, y);
        const A = at(x, y - 1);
        const B = at(x + 1, y);
        const C = at(x - 1, y);
        const D = at(x, y + 1);
        let p1 = P, p2 = P, p3 = P, p4 = P;
        if (C === A && C !== D && A !== B) p1 = A;
        if (A === B && A !== C && B !== D) p2 = B;
        if (D === C && D !== B && C !== A) p3 = C;
        if (B === D && B !== A && D !== C) p4 = D;
        up[y * 2][x * 2] = p1;
        up[y * 2][x * 2 + 1] = p2;
        up[y * 2 + 1][x * 2] = p3;
        up[y * 2 + 1][x * 2 + 1] = p4;
      }
    }

    // 3. 立体シェーディング＆カラーアウトラインを適用して描画
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d');

    const upAt = (x, y) => (x < 0 || y < 0 || x >= outW || y >= outH) ? '.' : up[y][x];

    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const ch = up[y][x];
        const baseHex = PAL[ch];
        if (!baseHex) continue;

        if (isOutlineChar(ch)) {
          // 黒縁取りを隣接する内部色の暗色（16-bitカラーアウトライン）に寄せる
          const neighbors = [upAt(x - 1, y), upAt(x + 1, y), upAt(x, y - 1), upAt(x, y + 1)];
          const colored = neighbors.find(n => n !== '.' && !isOutlineChar(n) && PAL[n]);
          if (colored) {
            const [r, g, b] = hexToRgb(PAL[colored]);
            ctx.fillStyle = rgbToCss(r * 0.28 + 12, g * 0.26 + 10, b * 0.30 + 18);
          } else {
            ctx.fillStyle = '#181a24';
          }
          ctx.fillRect(x, y, 1, 1);
          continue;
        }

        // 左上からの光・右下の影を計算（16-bit風の丸みと立体感）
        const nTop = upAt(x, y - 1);
        const nLeft = upAt(x - 1, y);
        const nBot = upAt(x, y + 1);
        const nRight = upAt(x + 1, y);
        const topEdge = nTop === '.' || isOutlineChar(nTop);
        const leftEdge = nLeft === '.' || isOutlineChar(nLeft);
        const botEdge = nBot === '.' || isOutlineChar(nBot);
        const rightEdge = nRight === '.' || isOutlineChar(nRight);

        let factor = 1.0;
        if (topEdge && leftEdge) factor = 1.24;
        else if (topEdge || leftEdge) factor = 1.12;
        else if (botEdge && rightEdge) factor = 0.78;
        else if (botEdge || rightEdge) factor = 0.87;
        else if ((x + y) % 2 === 0 && (nTop !== ch || nLeft !== ch)) factor = 1.05;

        // 細かいドット縦グラデーションで質感アップ
        const grad = 1.04 - (y / Math.max(1, outH)) * 0.1;
        ctx.fillStyle = shadeColor(baseHex, factor * grad);
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // 4. 外周に極細の控えめなディザハイライト（視認性向上）
    c._logicalW = w;
    c._logicalH = h;
    return c;
  }

  function getCanvas(key, flipX = false) {
    const cacheKey = key + (flipX ? '_flip16' : '_16');
    if (canvasCache.has(cacheKey)) return canvasCache.get(cacheKey);
    const rows = RAW[key];
    if (!rows) return null;
    const c = build16BitCanvas(rows, flipX);
    canvasCache.set(cacheKey, c);
    return c;
  }

  function getDataURL(key, scale = 3) {
    const cacheKey = key + '@16_' + scale;
    if (dataUrlCache.has(cacheKey)) return dataUrlCache.get(cacheKey);
    const src = getCanvas(key, false);
    if (!src) return '';
    // 16-bitの2倍解像度を活かして高精細DataURLを生成
    const c = document.createElement('canvas');
    const targetScale = Math.max(1, Math.round(scale));
    c.width = src.width * Math.max(1, Math.round(targetScale / 2));
    c.height = src.height * Math.max(1, Math.round(targetScale / 2));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/png');
    dataUrlCache.set(cacheKey, url);
    return url;
  }

  function draw(ctx, key, x, y, scale = 2, flipX = false, alpha = 1) {
    const img = getCanvas(key, flipX);
    if (!img) return;
    const lw = img._logicalW || (img.width / 2);
    const lh = img._logicalH || (img.height / 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, Math.round(x), Math.round(y), lw * scale, lh * scale);
    ctx.restore();
  }

  // スキルツリーやステータス用アイコン名マッピング
  const ICON_ALIAS = {
    sword: 'icon_sword',
    heart: 'icon_heart',
    potion: 'icon_potion',
    boot: 'icon_boot',
    target: 'icon_target',
    spark: 'icon_spark',
    twin: 'icon_twin',
    triple: 'icon_triple',
    coin: 'coin',
    key: 'key',
    crown: 'trophy_crown',
    clock: 'ac_hour',
    shield: 'ar_iron',
    skull: 'en_skeleton',
    flame: 'sk_flame',
    bolt: 'sk_thunder',
    book: 'ac_badge',
    party: 'cp_slime',
    gem: 'ac_sapph',
    star: 'sk_star'
  };

  function iconURL(name, scale = 3) {
    return getDataURL(ICON_ALIAS[name] || name, scale);
  }

  return {
    getCanvas,
    getDataURL,
    iconURL,
    draw,
    has: (k) => !!RAW[k]
  };
})();
