export type ColorCategoryId =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'purple'
  | 'neutral';

export interface ColorCategory {
  id: ColorCategoryId;
  label: string;
}

export interface TraditionalColor {
  id: string;
  code: string;
  name: string;
  yomi: string;
  hex: string;
  category: ColorCategoryId;
}

export const COLOR_CATEGORIES: ColorCategory[] = [
  { id: 'red', label: '赤・紅・桃' },
  { id: 'orange', label: '橙・茶・黄土' },
  { id: 'yellow', label: '黄・金' },
  { id: 'green', label: '緑・青磁' },
  { id: 'blue', label: '青・藍・水' },
  { id: 'purple', label: '紫・藤' },
  { id: 'neutral', label: '白・灰・黒' },
];

export const TRADITIONAL_COLORS: TraditionalColor[] = [
  // 赤・紅・桃（18色）
  { id: 'sakurairo', code: '001', name: '桜色', yomi: 'さくらいろ', hex: '#fef4f4', category: 'red' },
  { id: 'usuzakura', code: '002', name: '薄桜', yomi: 'うすざくら', hex: '#fdeff2', category: 'red' },
  { id: 'nadeshiko', code: '003', name: '撫子色', yomi: 'なでしこいろ', hex: '#eebbcb', category: 'red' },
  { id: 'tokiiro', code: '004', name: '鴇色', yomi: 'ときいろ', hex: '#f4b3c2', category: 'red' },
  { id: 'momoiro', code: '005', name: '桃色', yomi: 'ももいろ', hex: '#f09199', category: 'red' },
  { id: 'sango', code: '006', name: '珊瑚色', yomi: 'さんごいろ', hex: '#f5b1aa', category: 'red' },
  { id: 'ikkonzome', code: '007', name: '一斤染', yomi: 'いっこんぞめ', hex: '#f5b199', category: 'red' },
  { id: 'tsutsuji', code: '008', name: '躑躅色', yomi: 'つつじいろ', hex: '#e95295', category: 'red' },
  { id: 'botan', code: '009', name: '牡丹色', yomi: 'ぼたんいろ', hex: '#e7609e', category: 'red' },
  { id: 'karakurenai', code: '010', name: '韓紅', yomi: 'からくれない', hex: '#e95464', category: 'red' },
  { id: 'kurenai', code: '011', name: '紅色', yomi: 'くれないいろ', hex: '#d7003a', category: 'red' },
  { id: 'shuiro', code: '012', name: '朱色', yomi: 'しゅいろ', hex: '#e83929', category: 'red' },
  { id: 'shinku', code: '013', name: '真紅', yomi: 'しんく', hex: '#a22041', category: 'red' },
  { id: 'akane', code: '014', name: '茜色', yomi: 'あかねいろ', hex: '#b7282e', category: 'red' },
  { id: 'enji', code: '015', name: '臙脂色', yomi: 'えんじいろ', hex: '#b94047', category: 'red' },
  { id: 'suou', code: '016', name: '蘇芳', yomi: 'すおう', hex: '#9e3d3f', category: 'red' },
  { id: 'azuki', code: '017', name: '小豆色', yomi: 'あずきいろ', hex: '#96514d', category: 'red' },
  { id: 'ebicha', code: '018', name: '海老茶', yomi: 'えびちゃ', hex: '#773c30', category: 'red' },

  // 橙・茶・黄土（18色）
  { id: 'shinonome', code: '019', name: '東雲色', yomi: 'しののめいろ', hex: '#f19072', category: 'orange' },
  { id: 'anzu', code: '020', name: '杏色', yomi: 'あんずいろ', hex: '#f7b977', category: 'orange' },
  { id: 'kakiiro', code: '021', name: '柿色', yomi: 'かきいろ', hex: '#ed6d3d', category: 'orange' },
  { id: 'daidai', code: '022', name: '橙色', yomi: 'だいだいいろ', hex: '#ee7800', category: 'orange' },
  { id: 'mikan', code: '023', name: '蜜柑色', yomi: 'みかんいろ', hex: '#f08300', category: 'orange' },
  { id: 'bengara', code: '024', name: '弁柄色', yomi: 'べんがらいろ', hex: '#8f2e14', category: 'orange' },
  { id: 'terikaki', code: '025', name: '照柿', yomi: 'てりがき', hex: '#d37b56', category: 'orange' },
  { id: 'rakuda', code: '026', name: '駱駝色', yomi: 'らくだいろ', hex: '#bf794e', category: 'orange' },
  { id: 'kohaku', code: '027', name: '琥珀色', yomi: 'こはくいろ', hex: '#bf783a', category: 'orange' },
  { id: 'kitsune', code: '028', name: '狐色', yomi: 'きつねいろ', hex: '#d9972f', category: 'orange' },
  { id: 'oudo', code: '029', name: '黄土色', yomi: 'おうどいろ', hex: '#c39143', category: 'orange' },
  { id: 'kurumi', code: '030', name: '胡桃色', yomi: 'くるみいろ', hex: '#a86f4c', category: 'orange' },
  { id: 'chairo', code: '031', name: '茶色', yomi: 'ちゃいろ', hex: '#965042', category: 'orange' },
  { id: 'kuri', code: '032', name: '栗色', yomi: 'くりいろ', hex: '#762f07', category: 'orange' },
  { id: 'kogecha', code: '033', name: '焦茶', yomi: 'こげちゃ', hex: '#6f4b3e', category: 'orange' },
  { id: 'sencha', code: '034', name: '煎茶色', yomi: 'せんちゃいろ', hex: '#8c6450', category: 'orange' },
  { id: 'kuchiba', code: '035', name: '朽葉色', yomi: 'くちばいろ', hex: '#917347', category: 'orange' },
  { id: 'kurocha', code: '036', name: '黒茶', yomi: 'くろちゃ', hex: '#583822', category: 'orange' },

  // 黄・金（14色）
  { id: 'torinoko', code: '037', name: '鳥の子色', yomi: 'とりのこいろ', hex: '#fff1cf', category: 'yellow' },
  { id: 'neriiro', code: '038', name: '練色', yomi: 'ねりいろ', hex: '#ede4cd', category: 'yellow' },
  { id: 'usuki', code: '039', name: '薄黄', yomi: 'うすき', hex: '#f7e8aa', category: 'yellow' },
  { id: 'tamago', code: '040', name: '卵色', yomi: 'たまごいろ', hex: '#fcd575', category: 'yellow' },
  { id: 'karashi', code: '041', name: '芥子色', yomi: 'からしいろ', hex: '#d0af4c', category: 'yellow' },
  { id: 'nanohana', code: '042', name: '菜の花色', yomi: 'なのはないろ', hex: '#ffec47', category: 'yellow' },
  { id: 'kihada', code: '043', name: '黄蘗色', yomi: 'きはだいろ', hex: '#fef263', category: 'yellow' },
  { id: 'tanpopo', code: '044', name: '蒲公英色', yomi: 'たんぽぽいろ', hex: '#ffd900', category: 'yellow' },
  { id: 'yamabuki', code: '045', name: '山吹色', yomi: 'やまぶきいろ', hex: '#f8b500', category: 'yellow' },
  { id: 'ukon', code: '046', name: '鬱金色', yomi: 'うこんいろ', hex: '#fabf14', category: 'yellow' },
  { id: 'kiniro', code: '047', name: '金色', yomi: 'きんいろ', hex: '#e6b422', category: 'yellow' },
  { id: 'uguisucha', code: '048', name: '鶯茶', yomi: 'うぐいすちゃ', hex: '#715c1f', category: 'yellow' },
  { id: 'rikyucha', code: '049', name: '利休茶', yomi: 'りきゅうちゃ', hex: '#a59564', category: 'yellow' },
  { id: 'hiwacha', code: '050', name: '鶸茶', yomi: 'ひわちゃ', hex: '#8c8861', category: 'yellow' },

  // 緑・青磁（18色）
  { id: 'byakuroku', code: '051', name: '白緑', yomi: 'びゃくろく', hex: '#d6e9ca', category: 'green' },
  { id: 'yanagi', code: '052', name: '柳色', yomi: 'やなぎいろ', hex: '#a8c97f', category: 'green' },
  { id: 'wakakusa', code: '053', name: '若草色', yomi: 'わかくさいろ', hex: '#c3d825', category: 'green' },
  { id: 'hiwa', code: '054', name: '鶸色', yomi: 'ひわいろ', hex: '#d7cf3a', category: 'green' },
  { id: 'wakaba', code: '055', name: '若葉色', yomi: 'わかばいろ', hex: '#b9d08b', category: 'green' },
  { id: 'moegi', code: '056', name: '萌黄', yomi: 'もえぎ', hex: '#aacf53', category: 'green' },
  { id: 'uguisu', code: '057', name: '鶯色', yomi: 'うぐいすいろ', hex: '#928c36', category: 'green' },
  { id: 'matcha', code: '058', name: '抹茶色', yomi: 'まっちゃいろ', hex: '#c5c56a', category: 'green' },
  { id: 'koke', code: '059', name: '苔色', yomi: 'こけいろ', hex: '#69821b', category: 'green' },
  { id: 'matsuba', code: '060', name: '松葉色', yomi: 'まつばいろ', hex: '#839b5c', category: 'green' },
  { id: 'tokiwa', code: '061', name: '常磐色', yomi: 'ときわいろ', hex: '#007b43', category: 'green' },
  { id: 'chitosemidori', code: '062', name: '千歳緑', yomi: 'ちとせみどり', hex: '#316745', category: 'green' },
  { id: 'fukamidori', code: '063', name: '深緑', yomi: 'ふかみどり', hex: '#00552e', category: 'green' },
  { id: 'seiji', code: '064', name: '青磁色', yomi: 'せいじいろ', hex: '#7ebea5', category: 'green' },
  { id: 'sabiseiji', code: '065', name: '錆青磁', yomi: 'さびせいじ', hex: '#a6c8b2', category: 'green' },
  { id: 'mizuasagi', code: '066', name: '水浅葱', yomi: 'みずあさぎ', hex: '#80aba9', category: 'green' },
  { id: 'rokushou', code: '067', name: '緑青色', yomi: 'ろくしょういろ', hex: '#47885e', category: 'green' },
  { id: 'miru', code: '068', name: '海松色', yomi: 'みるいろ', hex: '#726d40', category: 'green' },

  // 青・藍・水（18色）
  { id: 'kamenozoki', code: '069', name: '瓶覗', yomi: 'かめのぞき', hex: '#a2d7dd', category: 'blue' },
  { id: 'mizu', code: '070', name: '水色', yomi: 'みずいろ', hex: '#bce2e8', category: 'blue' },
  { id: 'sora', code: '071', name: '空色', yomi: 'そらいろ', hex: '#a0d8ef', category: 'blue' },
  { id: 'asagi', code: '072', name: '浅葱色', yomi: 'あさぎいろ', hex: '#00a3af', category: 'blue' },
  { id: 'shinbashi', code: '073', name: '新橋色', yomi: 'しんばしいろ', hex: '#59b9c6', category: 'blue' },
  { id: 'nando', code: '074', name: '納戸色', yomi: 'なんどいろ', hex: '#008899', category: 'blue' },
  { id: 'sabiasagi', code: '075', name: '錆浅葱', yomi: 'さびあさぎ', hex: '#5c9291', category: 'blue' },
  { id: 'tetsuonando', code: '076', name: '鉄御納戸', yomi: 'てつおなんど', hex: '#455765', category: 'blue' },
  { id: 'tsuyukusa', code: '077', name: '露草色', yomi: 'つゆくさいろ', hex: '#38a1db', category: 'blue' },
  { id: 'hanada', code: '078', name: '縹色', yomi: 'はなだいろ', hex: '#2792c3', category: 'blue' },
  { id: 'ruri', code: '079', name: '瑠璃色', yomi: 'るりいろ', hex: '#1e50a2', category: 'blue' },
  { id: 'gunjou', code: '080', name: '群青色', yomi: 'ぐんじょういろ', hex: '#4c6cb3', category: 'blue' },
  { id: 'wasurenagusa', code: '081', name: '勿忘草色', yomi: 'わすれなぐさいろ', hex: '#89c3eb', category: 'blue' },
  { id: 'aiiro', code: '082', name: '藍色', yomi: 'あいいろ', hex: '#165e83', category: 'blue' },
  { id: 'koiai', code: '083', name: '濃藍', yomi: 'こいあい', hex: '#0f2350', category: 'blue' },
  { id: 'kachiiro', code: '084', name: '勝色', yomi: 'かちいろ', hex: '#202746', category: 'blue' },
  { id: 'konjou', code: '085', name: '紺青', yomi: 'こんじょう', hex: '#192f60', category: 'blue' },
  { id: 'kon', code: '086', name: '紺色', yomi: 'こんいろ', hex: '#223a70', category: 'blue' },

  // 紫・藤（14色）
  { id: 'fuji', code: '087', name: '藤色', yomi: 'ふじいろ', hex: '#bbbcde', category: 'purple' },
  { id: 'usuiro', code: '088', name: '薄色', yomi: 'うすいろ', hex: '#a89dac', category: 'purple' },
  { id: 'fujinezumi', code: '089', name: '藤鼠', yomi: 'ふじねずみ', hex: '#a6a5c4', category: 'purple' },
  { id: 'benifuji', code: '090', name: '紅藤', yomi: 'べにふじ', hex: '#cca6bf', category: 'purple' },
  { id: 'sumire', code: '091', name: '菫色', yomi: 'すみれいろ', hex: '#7058a3', category: 'purple' },
  { id: 'ayame', code: '092', name: '菖蒲色', yomi: 'あやめいろ', hex: '#674196', category: 'purple' },
  { id: 'kikyou', code: '093', name: '桔梗色', yomi: 'ききょういろ', hex: '#5654a2', category: 'purple' },
  { id: 'edomurasaki', code: '094', name: '江戸紫', yomi: 'えどむらさき', hex: '#745399', category: 'purple' },
  { id: 'murasaki', code: '095', name: '紫色', yomi: 'むらさきいろ', hex: '#884898', category: 'purple' },
  { id: 'kyoumurasaki', code: '096', name: '京紫', yomi: 'きょうむらさき', hex: '#9d5b8b', category: 'purple' },
  { id: 'kodaimurasaki', code: '097', name: '古代紫', yomi: 'こだいむらさき', hex: '#895b8a', category: 'purple' },
  { id: 'budou', code: '098', name: '葡萄色', yomi: 'ぶどういろ', hex: '#522f60', category: 'purple' },
  { id: 'nasukon', code: '099', name: '茄子紺', yomi: 'なすこん', hex: '#4e2a50', category: 'purple' },
  { id: 'kokimurasaki', code: '100', name: '濃紫', yomi: 'こきむらさき', hex: '#3d2148', category: 'purple' },

  // 白・灰・黒（14色）
  { id: 'gofun', code: '101', name: '胡粉色', yomi: 'ごふんいろ', hex: '#fffffc', category: 'neutral' },
  { id: 'shironeri', code: '102', name: '白練', yomi: 'しろねり', hex: '#f3f3f2', category: 'neutral' },
  { id: 'kinari', code: '103', name: '生成り', yomi: 'きなり', hex: '#f2eada', category: 'neutral' },
  { id: 'kaihaku', code: '104', name: '灰白', yomi: 'かいはく', hex: '#e9e4d4', category: 'neutral' },
  { id: 'shironezumi', code: '105', name: '白鼠', yomi: 'しろねずみ', hex: '#dcdddd', category: 'neutral' },
  { id: 'ginnezumi', code: '106', name: '銀鼠', yomi: 'ぎんねずみ', hex: '#afafb0', category: 'neutral' },
  { id: 'usuzumi', code: '107', name: '薄墨色', yomi: 'うすずみいろ', hex: '#a3a3a2', category: 'neutral' },
  { id: 'nezumi', code: '108', name: '鼠色', yomi: 'ねずみいろ', hex: '#949495', category: 'neutral' },
  { id: 'rikyunezumi', code: '109', name: '利休鼠', yomi: 'りきゅうねずみ', hex: '#888e7e', category: 'neutral' },
  { id: 'ainezumi', code: '110', name: '藍鼠', yomi: 'あいねずみ', hex: '#6c848d', category: 'neutral' },
  { id: 'keshizumi', code: '111', name: '消炭色', yomi: 'けしずみいろ', hex: '#524e4d', category: 'neutral' },
  { id: 'sumi', code: '112', name: '墨色', yomi: 'すみいろ', hex: '#33302d', category: 'neutral' },
  { id: 'kurotsurubami', code: '113', name: '黒橡', yomi: 'くろつるばみ', hex: '#2e2926', category: 'neutral' },
  { id: 'shikkoku', code: '114', name: '漆黒', yomi: 'しっこく', hex: '#17161a', category: 'neutral' },
];

export function getColorByHex(hex: string): TraditionalColor | undefined {
  const normalized = hex.trim().toLowerCase();
  return TRADITIONAL_COLORS.find((c) => c.hex.toLowerCase() === normalized);
}

export function getColorById(id: string): TraditionalColor | undefined {
  return TRADITIONAL_COLORS.find((c) => c.id === id);
}

export function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.72;
}
