export const aquariumGroups = [
  "Tetra", "Rasbora", "Danio", "Barb", "Bảy màu", "Molly, mún, kiếm",
  "Betta", "Sặc", "Ông tiên", "Cá đĩa", "Phượng hoàng", "Cầu vồng", "Cá chuột", "Cá khác",
] as const;

export type AquariumGroup = typeof aquariumGroups[number];
export type FinStyle = "fork" | "long" | "fan" | "sword" | "sail" | "angel" | "skirt";
export type FishPattern = "plain" | "stripe" | "bars" | "spots" | "wedge" | "patched" | "split" | "shoulder" | "neon";

type Variety = {
  name: string;
  scientific: string;
  lengthCm: number;
  body: string;
  stripe: string;
  fin: string;
  pattern: FishPattern;
  fins: FinStyle;
  description: string;
};

function fish(name: string, scientific: string, lengthCm: number, body: string, stripe: string, fin: string,
  pattern: FishPattern, fins: FinStyle, description: string): Variety {
  return { name, scientific, lengthCm, body: "#" + body, stripe: "#" + stripe, fin: "#" + fin, pattern, fins, description };
}

function group<T extends Record<string, Variety>>(name: AquariumGroup, entries: T) {
  const grouped = Object.entries(entries).map(([id, entry]) => [id, { ...entry, group: name }]);
  return Object.fromEntries(grouped) as { [K in keyof T]: Variety & { group: AquariumGroup } };
}

const neon = "Paracheirodon innesi";
const zebra = "Danio rerio";
const barb = "Puntigrus tetrazona";
const cherry = "Rohanella titteya";
const guppy = "Poecilia reticulata";
const endler = "Poecilia wingei";
const molly = "Poecilia sphenops";
const platy = "Xiphophorus maculatus";
const sword = "Xiphophorus hellerii";
const betta = "Betta splendens";
const dwarf = "Trichogaster lalius";
const angel = "Pterophyllum scalare";
const cockatoo = "Apistogramma cacatuoides";
const ram = "Mikrogeophagus ramirezi";

export const aquariumVarieties = {
  ...group("Tetra", {
    longNeon: fish("Neon vây dài", neon, 4, "9caebc", "29c8ff", "d0dde3", "neon", "long", "Sọc xanh đỏ của neon thường với vây dài."),
    congo: fish("Tetra Congo", "Phenacogrammus interruptus", 8, "827cb9", "e9a44e", "c6b7ec", "stripe", "long", "Lưng màu đồng, sườn lam tím và đuôi dài."),
    diamond: fish("Tetra kim cương", "Moenkhausia pittieri", 6, "b9b6c0", "eee6cf", "c8b3df", "spots", "fork", "Vảy bạc bắt sáng, vây có ánh tím nhạt."),
    blackSkirt: fish("Tetra váy đen", "Gymnocorymbus ternetzi", 6, "91939d", "26262b", "393740", "bars", "skirt", "Thân bạc có vạch đen và vây hậu môn dài."),
    whiteSkirt: fish("Tetra váy trắng", "Gymnocorymbus ternetzi", 6, "eee0e1", "dcc7cd", "f7eaed", "plain", "skirt", "Thân trắng ngọc trai, vây dài như váy."),
    serpae: fish("Tetra hồng nhung", "Hyphessobrycon eques", 4.5, "db4f31", "221921", "bf382b", "shoulder", "fork", "Thân đỏ cam với đốm đen ở vai."),
    lemon: fish("Tetra chanh", "Hyphessobrycon pulchripinnis", 4.5, "c4bb65", "f8e992", "d8ab24", "plain", "fork", "Thân ánh vàng chanh và vây vàng."),
    emperor: fish("Tetra hoàng đế", "Nematobrycon palmeri", 5.5, "8b7caa", "302947", "ddd1a3", "stripe", "long", "Dải tím sẫm chạy dọc thân."),
    penguin: fish("Tetra cánh cụt", "Thayeria boehlkei", 6, "b2aa8b", "252320", "d1cdbc", "stripe", "fork", "Sọc đen chạy dọc thân bạc về phía đuôi."),
    vonRio: fish("Tetra lửa Von Rio", "Hyphessobrycon flammeus", 4, "baa579", "de482c", "ed5437", "split", "fork", "Nửa sau đỏ lửa, nửa trước ánh bạc."),
    xray: fish("Tetra X-quang", "Pristella maxillaris", 4.5, "cccac2", "e7d35b", "e9d887", "plain", "fork", "Thân bạc sáng và vây vàng nhạt."),
    bleedingHeart: fish("Tetra tim đỏ", "Hyphessobrycon erythrostigma", 6.5, "c79296", "d7283c", "bd7a87", "shoulder", "fork", "Đốm đỏ nổi bật trên nền thân hồng bạc."),
  }),
  ...group("Rasbora", {
    harlequin: fish("Cá tam giác", "Trigonostigma heteromorpha", 4.5, "cf7849", "24242f", "eaa279", "wedge", "fork", "Thân cam đồng với mảng đen hình tam giác."),
    chili: fish("Cá trâm đỏ", "Boraras brigittae", 2, "dc453d", "472b2c", "e76750", "stripe", "fork", "Cá nhỏ màu đỏ với vệt sẫm dọc thân."),
    blackHarlequin: fish("Tam giác đen", "Trigonostigma heteromorpha", 4.5, "69516e", "221f32", "db7850", "wedge", "fork", "Thân tím sẫm và vây cam."),
    espei: fish("Tam giác Espei", "Trigonostigma espei", 3.5, "db8644", "302129", "eda25c", "wedge", "fork", "Thân cam đồng với vệt đen hình nêm."),
    hengeli: fish("Tam giác Hengeli", "Trigonostigma hengeli", 3.5, "c4b197", "392d2b", "d4b197", "wedge", "fork", "Thân bạc ánh cam với vệt sẫm ở nửa sau."),
    kubotai: fish("Rasbora xanh Kubotai", "Microdevario kubotai", 2.5, "a4be52", "e6f779", "d8e7a4", "stripe", "fork", "Thân nhỏ ánh xanh vàng chanh."),
    scissors: fish("Rasbora đuôi kéo", "Rasbora trilineata", 11, "b5b6b2", "454950", "afb8b7", "stripe", "long", "Cá thân bạc thon dài với đuôi chẻ sâu."),
    exclamation: fish("Rasbora dấu chấm than", "Boraras urophthalmoides", 2, "d69465", "3c2929", "dcad8c", "stripe", "fork", "Thân cam nhạt và dải đen ngắn."),
  }),
  ...group("Danio", {
    zebrafish: fish("Cá ngựa vằn", zebra, 5, "c5c3a7", "364a91", "d9d1aa", "stripe", "fork", "Các sọc lam bạc chạy dọc thân."),
    goldenZebra: fish("Ngựa vằn vàng", zebra, 5, "d8aa54", "f1e4b2", "e8c56f", "stripe", "fork", "Thân vàng nhạt với sọc bạc mờ."),
    longZebra: fish("Ngựa vằn vây dài", zebra, 6, "abb0ad", "38487d", "e4e5d6", "stripe", "long", "Sọc lam cùng vây và đuôi dài."),
    leopardDanio: fish("Danio da beo", zebra, 5, "bab38d", "363049", "d7cda6", "spots", "fork", "Thân vàng bạc lốm đốm sẫm."),
    galaxy: fish("Galaxy thiên hà", "Danio margaritatus", 2.5, "526078", "e9ca96", "e6653d", "spots", "fork", "Chấm ngọc trai trên nền thân xanh đêm."),
    emeraldDanio: fish("Danio lùn ngọc lục", "Danio erythromicron", 2.5, "b9a664", "467c52", "dd8c60", "bars", "fork", "Các sọc dọc xanh ngọc và vây cam."),
    whiteCloud: fish("Cá mây trắng", "Tanichthys albonubes", 4, "968b73", "d6e7f2", "db5352", "stripe", "fork", "Sọc bạc sáng, vây lưng và đuôi đỏ."),
  }),
  ...group("Barb", {
    cherryBarb: fish("Cá anh đào", cherry, 5, "da3a37", "671f29", "e44940", "stripe", "fork", "Thân đỏ anh đào có sọc sẫm."),
    tigerBarb: fish("Cá tứ vân", barb, 7, "e6a14d", "29242a", "ee603a", "bars", "fork", "Khoang đen trên nền vàng cam."),
    greenTiger: fish("Tứ vân xanh", barb, 7, "397b62", "233132", "bc4833", "bars", "fork", "Thân xanh sẫm với viền vây đỏ cam."),
    albinoTiger: fish("Tứ vân bạch tạng", barb, 7, "e9ce9c", "e3a76a", "ed9964", "bars", "fork", "Nền kem vàng với khoang nhạt."),
    albinoCherry: fish("Anh đào bạch tạng", cherry, 5, "edb9a7", "d97672", "ef8d79", "stripe", "fork", "Thân hồng đào nhạt và vây đỏ cam."),
    odessa: fish("Barb Odessa", "Pethia padamya", 6, "b6b1a7", "ce3043", "ada7a3", "stripe", "fork", "Dải đỏ rộng chạy dọc sườn."),
    goldBarb: fish("Barb vàng", "Barbodes semifasciolatus", 7, "dab43f", "615439", "e58942", "spots", "fork", "Thân vàng với đốm sẫm và vây cam."),
    denison: fish("Hồng mi Ấn Độ", "Sahyadria denisonii", 13, "b5bab5", "312e32", "c5b86d", "stripe", "fork", "Thân dài, có sọc đen và vệt đỏ ở đầu."),
  }),
  ...group("Bảy màu", {
    guppy: fish("Cá bảy màu", guppy, 4.5, "52a3ad", "283842", "ed9344", "spots", "fan", "Thân ánh lam và đuôi quạt màu cam."),
    fullRed: fish("Bảy màu đỏ toàn thân", guppy, 4.5, "c32d2a", "f0705b", "ee3932", "plain", "fan", "Thân và đuôi quạt đỏ."),
    fullBlack: fish("Bảy màu đen toàn thân", guppy, 4.5, "24262b", "50515b", "292730", "plain", "fan", "Đen sẫm từ thân đến đuôi."),
    moscowBlue: fish("Bảy màu Moscow lam", guppy, 4.5, "1f609c", "538ecb", "3168a8", "plain", "fan", "Xanh lam ánh kim toàn thân."),
    moscowGreen: fish("Bảy màu Moscow lục", guppy, 4.5, "21836a", "53cb93", "1b725e", "plain", "fan", "Thân xanh lục ánh kim và đuôi quạt sẫm."),
    platinumGuppy: fish("Bảy màu trắng bạch kim", guppy, 4.5, "dbe5ec", "f1f1ee", "f2f2ef", "plain", "fan", "Thân bạc và vây trắng ngọc trai."),
    albinoGuppy: fish("Bảy màu đỏ bạch tạng", guppy, 4.5, "eeb3a1", "ce6f69", "ef4734", "plain", "fan", "Thân kem hồng với đuôi đỏ."),
    redSnake: fish("Bảy màu da rắn đỏ", guppy, 4.5, "aa9f4a", "4c3427", "d74235", "spots", "fan", "Hoa văn sẫm trên thân vàng, đuôi đỏ."),
    yellowSnake: fish("Bảy màu da rắn vàng", guppy, 4.5, "d8c24f", "453829", "eccb53", "spots", "fan", "Vàng óng với hoa văn đen."),
    koiGuppy: fish("Bảy màu Koi đỏ trắng", guppy, 4.5, "dddcd3", "e1533b", "df4433", "patched", "fan", "Thân trắng với mảng đỏ ở đầu và đuôi."),
    tuxedo: fish("Bảy màu tuxedo lam", guppy, 4.5, "b5c7cc", "22334b", "59b8f3", "split", "fan", "Nửa sau thân sẫm và đuôi xanh trời."),
    blackEndler: fish("Endler vạch đen", endler, 3, "57b097", "272a31", "eea45a", "bars", "fork", "Thân ánh xanh cam có vạch đen."),
    tigerEndler: fish("Endler hổ", endler, 3, "d0ac52", "38302a", "e5a446", "bars", "fan", "Khoang đen kiểu da hổ."),
    japanEndler: fish("Endler Japan lam", endler, 3, "7dabca", "f3984c", "c8d5df", "split", "fork", "Thân ánh lam với mảng cam ở vai."),
    goldenEndler: fish("Endler hổ vàng", endler, 3, "e5c155", "413132", "e9cd5c", "bars", "fan", "Vàng tươi với sọc đen mảnh."),
  }),
  ...group("Molly, mún, kiếm", {
    blackMolly: fish("Molly đen", molly, 8, "29282c", "545057", "323137", "plain", "fan", "Toàn thân đen nhung."),
    dalmatianMolly: fish("Molly đốm trắng đen", molly, 8, "d5d3ce", "302c37", "e5e3db", "spots", "fan", "Nền trắng bạc lốm đốm đen."),
    dustMolly: fish("Molly bụi vàng", molly, 8, "e6b444", "30282a", "4c3929", "split", "fan", "Nửa trước vàng, nửa sau đen."),
    sailfin: fish("Molly buồm bạch kim", "Poecilia latipinna", 10, "d9e4e6", "f2f6f1", "d2e6eb", "plain", "sail", "Thân bạch kim với vây lưng cao."),
    wagtail: fish("Mún đỏ đuôi đen", platy, 6, "df5639", "a23030", "382831", "plain", "fan", "Thân đỏ cam, vây và đuôi đen."),
    sunset: fish("Mún hoàng hôn", platy, 6, "ebb64a", "e25b39", "ec9450", "split", "fan", "Thân vàng chuyển sang đỏ cam ở đuôi."),
    mickey: fish("Mún đốm đuôi", platy, 6, "e7b74f", "302825", "ed9d43", "spots", "fan", "Cá màu vàng có đốm đen gần đuôi."),
    bluePlaty: fish("Mún lam", platy, 6, "529abe", "32658a", "749eb9", "plain", "fan", "Sườn ánh xanh lam."),
    redSword: fish("Kiếm đỏ", sword, 10, "d64032", "ed7452", "e64f39", "plain", "sword", "Đỏ tươi với thùy đuôi dưới kéo dài."),
    greenSword: fish("Kiếm xanh tự nhiên", sword, 11, "a7a463", "a55342", "ded186", "stripe", "sword", "Thân ô liu và sọc nâu đỏ."),
    kohaku: fish("Kiếm đỏ trắng Kohaku", sword, 10, "e2ddd0", "e46443", "e45d42", "patched", "sword", "Nền trắng phối mảng đỏ cam."),
    pineapple: fish("Kiếm dứa vàng", sword, 10, "d7ab42", "5f4938", "e58543", "spots", "sword", "Vàng óng với vây đỏ cam."),
  }),
  ...group("Betta", {
    betta: fish("Cá betta", betta, 7, "3e65a5", "28375e", "bd3f60", "plain", "long", "Thân xanh lam với vây đỏ xanh."),
    blueBetta: fish("Betta Halfmoon lam", betta, 7, "355db4", "79b4ed", "4277d1", "plain", "fan", "Đuôi quạt lớn màu lam."),
    redBetta: fish("Betta Halfmoon đỏ", betta, 7, "be343a", "e95e56", "df433e", "plain", "fan", "Thân đỏ và đuôi xòe."),
    whiteBetta: fish("Betta Halfmoon trắng", betta, 7, "e5dbdf", "ffebef", "efe6ed", "plain", "fan", "Vây dài trắng ngọc trai."),
    crownBetta: fish("Betta Crowntail đen", betta, 7, "25242d", "4a4956", "36323e", "plain", "long", "Thân đen và các tia đuôi dài."),
    copper: fish("Betta đồng", betta, 7, "ac644d", "d69779", "c47a61", "plain", "fan", "Ánh đồng và vàng hồng."),
    koiBetta: fish("Betta Koi Plakat", betta, 6, "dfd7ca", "d65b40", "d88673", "patched", "fan", "Vây ngắn, mảng trắng và đỏ cam."),
    nemo: fish("Betta Nemo Plakat", betta, 6, "e3a343", "b93939", "e36a41", "patched", "fan", "Thân loang cam, vàng và đỏ."),
    galaxyBetta: fish("Betta Galaxy Plakat", betta, 6, "334e7c", "e7e3e4", "a84861", "spots", "fan", "Nền sẫm có chấm xanh và trắng."),
    dumbo: fish("Betta Dumbo tím", betta, 7, "987fba", "d3c3f1", "c2a9e4", "plain", "fan", "Màu tím oải hương với vây lớn."),
    mustard: fish("Betta Mustard Gas", betta, 7, "29516e", "3e7d93", "e5ad43", "plain", "fan", "Thân xanh sẫm và vây vàng mù tạt."),
  }),
  ...group("Sặc", {
    honey: fish("Cá sặc mật ong", "Trichogaster chuna", 5, "e4a73c", "dd7140", "efb35d", "plain", "sail", "Màu vàng mật ong, thường lượn ở tầng trên."),
    dwarf: fish("Cá sặc gấm", dwarf, 7, "59aacc", "dc5433", "8abac5", "bars", "sail", "Sọc lam và đỏ cam xen kẽ."),
    pearl: fish("Cá sặc trân châu", "Trichopodus leerii", 11, "a69c8e", "ede0bd", "d7a282", "spots", "sail", "Thân ánh bạc có chấm ngọc trai."),
    powder: fish("Sặc gấm lam phấn", dwarf, 7, "83bedd", "b5dcec", "a2c9d8", "plain", "sail", "Toàn thân xanh lam phấn."),
    flameGourami: fish("Sặc gấm đỏ lửa", dwarf, 7, "e45734", "f38d53", "4babbf", "plain", "sail", "Sườn đỏ cam và vây lưng xanh."),
    neonGourami: fish("Sặc gấm lam neon", dwarf, 7, "4aadd2", "c75441", "65beca", "bars", "sail", "Nền xanh sáng với các sọc đỏ."),
    moonlight: fish("Sặc ánh trăng", "Trichopodus microlepis", 13, "b9c7bb", "edf5d7", "d4e3c8", "plain", "sail", "Thân bạc xanh sáng."),
    opaline: fish("Sặc cẩm thạch", "Trichopodus trichopterus", 12, "719bb1", "37495e", "89b1c4", "patched", "sail", "Thân lam với mảng sẫm loang."),
    goldGourami: fish("Sặc vàng", "Trichopodus trichopterus", 12, "d5aa50", "716044", "ddb260", "spots", "sail", "Thân vàng óng với các đốm sẫm."),
    sparkling: fish("Sặc lấp lánh", "Trichopsis pumila", 4, "8a7864", "78c4c4", "be967e", "spots", "sail", "Thân nhỏ với các chấm xanh lấp lánh."),
    chocolate: fish("Sặc chocolate", "Sphaerichthys osphromenoides", 5, "775344", "e0c6a0", "a37d63", "bars", "sail", "Thân nâu với các khoang màu kem."),
  }),
  ...group("Ông tiên", {
    angelfish: fish("Cá ông tiên", angel, 13, "c3bdad", "353039", "c0bbac", "bars", "angel", "Thân dẹp cao, vây kéo dài."),
    koiAngel: fish("Ông tiên Koi", angel, 13, "e2daca", "db7138", "c6bdb1", "patched", "angel", "Thân trắng, đỉnh đầu cam và các mảng loang."),
    marbleAngel: fish("Ông tiên cẩm thạch", angel, 13, "dcd8c8", "302c35", "c7c2b6", "patched", "angel", "Các mảng đen loang trên nền bạc."),
    blackAngel: fish("Ông tiên đen", angel, 13, "2c2c35", "47444d", "3b3943", "plain", "angel", "Đen than toàn thân với vây nhọn."),
    goldAngel: fish("Ông tiên vàng", angel, 13, "dbbb70", "f2d779", "e8c877", "plain", "angel", "Lưng vàng ấm trên nền bụng bạc."),
    platinumAngel: fish("Ông tiên bạch kim", angel, 13, "dfebec", "f2f5ef", "e0ebed", "plain", "angel", "Thân trắng bạc và vây ánh ngọc."),
    zebraAngel: fish("Ông tiên ngựa vằn", angel, 13, "c7c1aa", "323038", "c4beac", "bars", "angel", "Nhiều sọc đứng đen trên thân bạc."),
    blueAngel: fish("Ông tiên Philippine lam", angel, 13, "8caec6", "526d88", "a3c5dc", "bars", "angel", "Thân xanh ánh ngọc với sọc mờ."),
    altum: fish("Ông tiên Altum", "Pterophyllum altum", 16, "baab8e", "4a352a", "bca98a", "bars", "angel", "Trán dốc, thân cao và sọc nâu đậm."),
  }),
  ...group("Cá đĩa", {
    discus: fish("Cá đĩa", "Symphysodon spp.", 17, "b92f29", "21abd7", "99434b", "patched", "skirt", "Thân tròn dẹp với hoa văn lam đỏ."),
    heckel: fish("Đĩa Heckel tự nhiên", "Symphysodon discus", 17, "a96834", "352019", "904527", "bars", "skirt", "Thân nâu đỏ có các sọc đứng sẫm."),
    brownDiscus: fish("Đĩa nâu tự nhiên", "Symphysodon aequifasciatus", 17, "98602e", "50301c", "80502a", "bars", "skirt", "Thân nâu caramel, vạch đứng nhẹ, vân lam tập trung ở trán và vây."),
    royalBlueDiscus: fish("Đĩa xanh hoàng gia tự nhiên", "Symphysodon haraldi", 17, "a34225", "20a1c9", "864147", "stripe", "skirt", "Nền nâu đồng với nhiều vân xanh lam và vạch đứng sẫm."),
  }),
  ...group("Phượng hoàng", {
    ram: fish("Cá phượng hoàng", ram, 6, "c5a45e", "537ba0", "d58f69", "spots", "sail", "Thân vàng đồng có ánh lam."),
    electricRam: fish("Phượng hoàng lam điện", ram, 6, "4ab9db", "93d9e7", "62b7d1", "plain", "sail", "Thân xanh lam điện."),
    goldRam: fish("Phượng hoàng vàng", ram, 6, "e2af60", "f2d588", "e59c62", "plain", "sail", "Toàn thân vàng ấm."),
    blackRam: fish("Phượng hoàng đen", ram, 6, "373a40", "70a9bf", "454753", "spots", "sail", "Nền đen sẫm có điểm ánh lam."),
    bolivian: fish("Phượng hoàng Bolivia", "Mikrogeophagus altispinosus", 8, "bba579", "4f4239", "cb8f73", "shoulder", "sail", "Thân vàng nâu có đốm sẫm ở sườn."),
    doubleRed: fish("Apisto Cockatoo đỏ kép", cockatoo, 7, "a89572", "3e332d", "e24c32", "stripe", "sail", "Thân sọc đen, vây lưng và đuôi đỏ."),
    orangeCockatoo: fish("Apisto Cockatoo cam", cockatoo, 7, "bca17a", "474138", "ed8939", "stripe", "sail", "Vây lưng và đuôi cam sáng."),
    agassizii: fish("Apisto Agassizii đỏ lửa", "Apistogramma agassizii", 8, "b5a174", "4f4038", "d85737", "stripe", "long", "Thân thon với dải sẫm và đuôi đỏ."),
    borellii: fish("Apisto Borellii Opal", "Apistogramma borellii", 6, "88a9b4", "4d7194", "d2bd73", "stripe", "sail", "Thân lam nhạt và ánh vàng ở đầu."),
  }),
  ...group("Cầu vồng", {
    boesemani: fish("Cầu vồng Boesemani", "Melanotaenia boesemani", 12, "657eb3", "e3a149", "db9f56", "split", "fork", "Nửa trước lam tím và nửa sau vàng cam."),
    dwarfRainbow: fish("Cầu vồng neon lùn", "Melanotaenia praecox", 8, "4c93c4", "78c6ee", "e05747", "plain", "fork", "Thân xanh ánh điện và vây đỏ."),
    turquoise: fish("Cầu vồng ngọc lam", "Melanotaenia lacustris", 12, "6eaeb9", "ace8d9", "c6d9ce", "plain", "fork", "Lưng ngọc lam, bụng bạc vàng."),
    redRainbow: fish("Cầu vồng đỏ", "Glossolepis incisus", 13, "be4945", "e86c66", "d35145", "plain", "fork", "Toàn thân đỏ và lưng cao."),
    threadfin: fish("Cầu vồng vây sợi", "Iriatherina werneri", 5, "ada785", "d8c9a2", "92919e", "plain", "long", "Thân mảnh với các tia vây kéo dài."),
    forktail: fish("Mắt xanh đuôi chẻ", "Pseudomugil furcatus", 5.5, "c6ba7b", "88b9ce", "e3c74b", "plain", "long", "Vây vàng và đuôi chẻ."),
  }),
  ...group("Cá chuột", {
    bronzeCory: fish("Cá chuột", "Osteogaster aeneus", 7, "a69b74", "637c5c", "b8a889", "stripe", "fork", "Thân ánh đồng, thường tìm thức ăn gần đáy."),
  }),
};
