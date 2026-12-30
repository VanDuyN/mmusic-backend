/**
 * Demo catalogue. Every artist, title and lyric here is made up for this
 * project, and the audio is synthesised by `npm run media:generate`.
 */
export interface SeedArtist {
  id: string;
  name: string;
  title: string;
}
export interface SeedCategory {
  id: string;
  name: string;
  title: string;
}
export interface SeedAlbum {
  id: string;
  name: string;
  title: string;
  artistId: string;
  songIds: string[];
}
export interface SeedSong {
  id: string;
  name: string;
  artistIds: string[];
  categoryIds: string[];
  lyrics: string;
  /** Has lyrics without times, as an example of that. */
  isNotTimed?: true;
  /** Tempo and root note (MIDI number) for the generated placeholder track. */
  tone: { bpm: number; root: number; minor: boolean };
}

export const artists: SeedArtist[] = [
  { id: "artist-hai-dang", name: "Hải Đăng", title: "Nghệ sĩ guitar mộc" },
  { id: "artist-may-ha", name: "Mây Hạ", title: "Giọng ca indie pop" },
  { id: "artist-tram-dem", name: "Trạm Đêm", title: "Nhóm nhạc lo-fi" },
  { id: "artist-lam-phong", name: "Lam Phong", title: "Nhà sản xuất điện tử" },
  { id: "artist-song-que", name: "Sông Quê", title: "Nhóm nhạc dân gian đương đại" },
  { id: "artist-an-nhien", name: "An Nhiên", title: "Nghệ sĩ piano" },
];

export const categories: SeedCategory[] = [
  { id: "category-acoustic", name: "Acoustic", title: "Mộc mạc và gần gũi" },
  { id: "category-lofi", name: "Lo-fi", title: "Học bài và làm việc" },
  { id: "category-electronic", name: "Điện tử", title: "Nhịp nhanh, nhiều năng lượng" },
  { id: "category-piano", name: "Piano", title: "Thư giãn và dễ ngủ" },
  { id: "category-folk", name: "Dân gian", title: "Âm hưởng quê nhà" },
  { id: "category-indie", name: "Indie", title: "Nghệ sĩ độc lập" },
];

const tone = (bpm: number, root: number, minor = false) => ({ bpm, root, minor });

export const songs: SeedSong[] = [
  {
    id: "song-01",
    name: "Bến Cũ Chiều Mưa",
    artistIds: ["artist-hai-dang"],
    categoryIds: ["category-acoustic"],
    lyrics:
      "Mưa rơi nghiêng qua bến cũ\nĐò ai neo đợi bên sông\nTa về gom từng sợi nắng\nPhơi khô một thoáng chờ mong",
    tone: tone(84, 57, true),
  },
  {
    id: "song-02",
    name: "Đường Về Ngọn Đồi",
    artistIds: ["artist-hai-dang", "artist-may-ha"],
    categoryIds: ["category-acoustic", "category-indie"],
    lyrics:
      "Con dốc nhỏ dẫn lên đồi gió\nCỏ may vương đầy gấu quần\nMình ngồi đếm từng ô cửa sáng\nThấy nhà mình ở rất gần",
    tone: tone(96, 60),
  },
  {
    id: "song-03",
    name: "Cà Phê Tháng Tám",
    artistIds: ["artist-hai-dang"],
    categoryIds: ["category-acoustic"],
    lyrics: "Giọt nâu rơi chậm hơn kim đồng hồ\nTháng Tám ngồi im bên ô cửa mở",
    tone: tone(78, 62),
  },
  {
    id: "song-04",
    name: "Áo Vàng Mây Trắng",
    artistIds: ["artist-may-ha"],
    categoryIds: ["category-indie"],
    lyrics:
      "Áo vàng bay ngang trời mây trắng\nPhố hôm nay bỗng rộng thêm ra\nMột câu chào rơi trong túi áo\nĐem về nhà nở thành hoa",
    tone: tone(108, 64),
  },
  {
    id: "song-05",
    name: "Gửi Mùa Hè Sau",
    artistIds: ["artist-may-ha"],
    categoryIds: ["category-indie"],
    lyrics: "Gửi mùa hè sau một lá thư\nTrong thư có tiếng ve còn ngái ngủ",
    tone: tone(102, 59),
  },
  {
    id: "song-06",
    name: "Tin Nhắn Chưa Gửi",
    artistIds: ["artist-may-ha", "artist-tram-dem"],
    categoryIds: ["category-indie", "category-lofi"],
    lyrics: "Gõ rồi lại xoá\nĐêm dài hơn màn hình\nMột dấu chấm lửng\nĐứng canh chừng một mình",
    isNotTimed: true,
    tone: tone(80, 58, true),
  },
  {
    id: "song-07",
    name: "Ga Cuối 23 Giờ",
    artistIds: ["artist-tram-dem"],
    categoryIds: ["category-lofi"],
    lyrics: "",
    tone: tone(72, 55, true),
  },
  {
    id: "song-08",
    name: "Bàn Học Cạnh Cửa Sổ",
    artistIds: ["artist-tram-dem"],
    categoryIds: ["category-lofi"],
    lyrics: "",
    tone: tone(76, 60),
  },
  {
    id: "song-09",
    name: "Đèn Vàng Ngã Tư",
    artistIds: ["artist-tram-dem"],
    categoryIds: ["category-lofi"],
    lyrics: "",
    tone: tone(70, 53, true),
  },
  {
    id: "song-10",
    name: "Tín Hiệu Số 9",
    artistIds: ["artist-lam-phong"],
    categoryIds: ["category-electronic"],
    lyrics: "",
    tone: tone(126, 57, true),
  },
  {
    id: "song-11",
    name: "Thành Phố Không Ngủ",
    artistIds: ["artist-lam-phong"],
    categoryIds: ["category-electronic"],
    lyrics: "Đèn nối đèn thành một dòng sông\nThành phố thức mà không cần cớ",
    tone: tone(124, 62, true),
  },
  {
    id: "song-12",
    name: "Vệ Tinh",
    artistIds: ["artist-lam-phong", "artist-may-ha"],
    categoryIds: ["category-electronic", "category-indie"],
    lyrics: "Em là vệ tinh đi vòng rất khẽ\nQuanh một người ngủ quên mặt đất",
    tone: tone(118, 64),
  },
  {
    id: "song-13",
    name: "Mùa Nước Nổi",
    artistIds: ["artist-song-que"],
    categoryIds: ["category-folk"],
    lyrics:
      "Nước lên trắng xoá chân bờ\nĐiên điển vàng rực bất ngờ tháng Mười\nChiếc xuồng chở một tiếng cười\nTừ nhà ngoại xuống tận nơi chợ phiên",
    tone: tone(88, 62),
  },
  {
    id: "song-14",
    name: "Hội Làng Tháng Giêng",
    artistIds: ["artist-song-que"],
    categoryIds: ["category-folk"],
    lyrics: "Trống gọi từ đầu ngõ\nCờ bay kín sân đình\nÁo ai màu lá mạ\nĐứng nép bên cội đình",
    tone: tone(112, 57),
  },
  {
    id: "song-15",
    name: "Khúc Ru Ban Mai",
    artistIds: ["artist-an-nhien"],
    categoryIds: ["category-piano"],
    lyrics: "",
    tone: tone(66, 60),
  },
  {
    id: "song-16",
    name: "Giọt Sương",
    artistIds: ["artist-an-nhien"],
    categoryIds: ["category-piano"],
    lyrics: "",
    tone: tone(62, 65),
  },
  {
    id: "song-17",
    name: "Thư Viện Cũ",
    artistIds: ["artist-an-nhien", "artist-tram-dem"],
    categoryIds: ["category-piano", "category-lofi"],
    lyrics: "",
    tone: tone(68, 57, true),
  },
];

export const albums: SeedAlbum[] = [
  {
    id: "album-mua-bong-may",
    name: "Mưa Bóng Mây",
    title: "Album phòng thu của Hải Đăng",
    artistId: "artist-hai-dang",
    songIds: ["song-01", "song-02", "song-03"],
  },
  {
    id: "album-ao-vang",
    name: "Áo Vàng",
    title: "EP đầu tay của Mây Hạ",
    artistId: "artist-may-ha",
    songIds: ["song-04", "song-05", "song-06"],
  },
  {
    id: "album-chuyen-tau-khuya",
    name: "Chuyến Tàu Khuya",
    title: "Lo-fi cho những đêm dài",
    artistId: "artist-tram-dem",
    songIds: ["song-07", "song-08", "song-09"],
  },
  {
    id: "album-song-ngan",
    name: "Sóng Ngắn",
    title: "Nhạc điện tử của Lam Phong",
    artistId: "artist-lam-phong",
    songIds: ["song-10", "song-11", "song-12"],
  },
  {
    id: "album-que-nha",
    name: "Quê Nhà",
    title: "Dân gian đương đại",
    artistId: "artist-song-que",
    songIds: ["song-13", "song-14"],
  },
  {
    id: "album-tinh-lang",
    name: "Tĩnh Lặng",
    title: "Độc tấu piano",
    artistId: "artist-an-nhien",
    songIds: ["song-15", "song-16", "song-17"],
  },
];

export const mediaPaths = {
  avatar: "images/avatar-default.png",
  artist: (id: string) => `images/artists/${id}.png`,
  album: (id: string) => `images/albums/${id}.png`,
  category: (id: string) => `images/categories/${id}.png`,
  song: (id: string) => `images/songs/${id}.png`,
  audio: (id: string) => `audio/${id}.mp3`,
};
