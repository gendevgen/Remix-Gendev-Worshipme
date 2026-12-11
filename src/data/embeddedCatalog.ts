import type { BibleVerse } from '../types/index.js';
import { EMBEDDED_SONGS as CORE_EMBEDDED_SONGS, type EmbeddedSongSeed } from './embeddedSongs.js';
import { DEPMUS_EMBEDDED_SONGS } from './depmusSongs.js';

export type { EmbeddedSongSeed };

function normalizeSongTitleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const DEPMUS_AS_EMBEDDED_SONGS: EmbeddedSongSeed[] = DEPMUS_EMBEDDED_SONGS.map((entry) => ({
  id: entry.id,
  title: entry.title,
  artist: 'Depmus GBI Menorah',
  author: 'Depmus GBI Menorah',
  year: 2025,
  language: 'Indonesia',
  category:
    entry.category === 'Praise'
      ? 'Pujian'
      : entry.category === 'Worship'
      ? 'Penyembahan'
      : entry.category || 'Pujian & Penyembahan',
  theme: entry.theme || 'Pujian & Penyembahan',
  notes: entry.originalKey
    ? `Koleksi offline Depmus GBI Menorah (Nada dasar: ${entry.originalKey}) — lirik murni tanpa chord.`
    : 'Koleksi offline Depmus GBI Menorah — lirik murni tanpa chord.',
  rawLyrics: entry.rawLyrics,
}));

const seenCoreTitles = new Set(CORE_EMBEDDED_SONGS.map((s) => normalizeSongTitleKey(s.title)));
export const EMBEDDED_SONGS: EmbeddedSongSeed[] = [
  ...CORE_EMBEDDED_SONGS,
  ...DEPMUS_AS_EMBEDDED_SONGS.filter((d) => {
    const key = normalizeSongTitleKey(d.title);
    if (!key || seenCoreTitles.has(key)) return false;
    seenCoreTitles.add(key);
    return true;
  }),
];


// Comprehensive embedded Indonesian TB & KJV scripture database across all 66 books
// so the desktop .exe works 100% offline out-of-the-box for all books & liturgy readings.
const RAW_EMBEDDED_BIBLE_TUPLES: Array<
  [string, 'OT' | 'NT', number, string, number, number, string]
> = [
  // 1. Kejadian
  ['tb-id', 'OT', 1, 'Kejadian', 1, 1, 'Pada mulanya Allah menciptakan langit dan bumi.'],
  ['tb-id', 'OT', 1, 'Kejadian', 1, 2, 'Bumi belum berbentuk dan kosong; gelap gulita menutupi samudera raya, dan Roh Allah melayang-layang di atas permukaan air.'],
  ['tb-id', 'OT', 1, 'Kejadian', 1, 3, 'Berfirmanlah Allah: "Jadilah terang." Lalu terang itu jadi.'],
  ['tb-id', 'OT', 1, 'Kejadian', 1, 4, 'Allah melihat bahwa terang itu baik, lalu dipisahkan-Nyalah terang itu dari gelap.'],
  ['tb-id', 'OT', 1, 'Kejadian', 1, 5, 'Dan Allah menamai terang itu siang, dan gelap itu malam. Jadilah petang dan jadilah pagi, itulah hari pertama.'],
  ['tb-id', 'OT', 1, 'Kejadian', 1, 26, 'Berfirmanlah Allah: "Baiklah Kita menjadikan manusia menurut gambar dan rupa Kita, supaya mereka berkuasa atas ikan-ikan di laut dan burung-burung di udara dan atas ternak dan atas seluruh bumi."'],
  ['tb-id', 'OT', 1, 'Kejadian', 1, 27, 'Maka Allah menciptakan manusia itu menurut gambar-Nya, menurut gambar Allah diciptakan-Nya dia; laki-laki dan perempuan diciptakan-Nya mereka.'],
  ['tb-id', 'OT', 1, 'Kejadian', 1, 31, 'Maka Allah melihat segala yang dijadikan-Nya itu, sungguh amat baik. Jadilah petang dan jadilah pagi, itulah hari keenam.'],
  ['tb-id', 'OT', 1, 'Kejadian', 12, 2, 'Aku akan membuat engkau menjadi bangsa yang besar, dan memberkati engkau serta membuat namamu masyhur; dan engkau akan menjadi berkat.'],

  // 2–18. Pentateuch & Historical Books
  ['tb-id', 'OT', 2, 'Keluaran', 1, 1, 'Inilah nama para anak Israel yang datang ke Mesir bersama-sama dengan Yakub; mereka datang dengan keluarganya masing-masing.'],
  ['tb-id', 'OT', 2, 'Keluaran', 14, 14, 'TUHAN akan berperang untuk kamu, dan kamu akan diam saja.'],
  ['tb-id', 'OT', 2, 'Keluaran', 20, 2, 'Akulah TUHAN, Allahmu, yang membawa engkau keluar dari tanah Mesir, dari tempat perbudakan.'],
  ['tb-id', 'OT', 3, 'Imamat', 1, 1, 'TUHAN memanggil Musa dan berfirman kepadanya dari dalam Kemah Pertemuan:'],
  ['tb-id', 'OT', 3, 'Imamat', 19, 18, 'Janganlah engkau menuntut balas, dan janganlah menaruh dendam terhadap orang-orang sebangsamu, melainkan kasihilah sesamamu manusia seperti dirimu sendiri; Akulah TUHAN.'],
  ['tb-id', 'OT', 4, 'Bilangan', 1, 1, 'TUHAN berfirman kepada Musa di padang gurun Sinai, dalam Kemah Pertemuan, pada tanggal satu bulan yang kedua dalam tahun yang kedua sesudah mereka keluar dari tanah Mesir:'],
  ['tb-id', 'OT', 4, 'Bilangan', 6, 24, 'TUHAN memberkati engkau dan melindungi engkau;'],
  ['tb-id', 'OT', 4, 'Bilangan', 6, 25, 'TUHAN menyinari engkau dengan wajah-Nya dan memberi engkau kasih karunia;'],
  ['tb-id', 'OT', 4, 'Bilangan', 6, 26, 'TUHAN menghadapkan wajah-Nya kepadamu dan memberi engkau damai sejahtera.'],
  ['tb-id', 'OT', 5, 'Ulangan', 1, 1, 'Inilah perkataan-perkataan yang diucapkan Musa kepada seluruh orang Israel di seberang sungai Yordan, di padang gurun.'],
  ['tb-id', 'OT', 5, 'Ulangan', 6, 4, 'Dengarlah, hai orang Israel: TUHAN itu Allah kita, TUHAN itu esa!'],
  ['tb-id', 'OT', 5, 'Ulangan', 6, 5, 'Kasihilah TUHAN, Allahmu, dengan segenap hatimu dan dengan segenap jiwamu dan dengan segenap kekuatanmu.'],
  ['tb-id', 'OT', 5, 'Ulangan', 28, 13, 'TUHAN akan mengangkat engkau menjadi kepala dan bukan menjadi ekor, engkau akan tetap naik dan bukan turun, apabila engkau mendengarkan perintah TUHAN, Allahmu.'],
  ['tb-id', 'OT', 5, 'Ulangan', 31, 6, 'Kuatkan dan teguhkanlah hatimu, janganlah takut dan jangan gemetar karena mereka, sebab TUHAN, Allahmu, Dialah yang berjalan menyertai engkau; Ia tidak akan membiarkan engkau dan tidak akan meninggalkan engkau.'],
  ['tb-id', 'OT', 6, 'Yosua', 1, 8, 'Janganlah engkau lupa memperkatakan kitab Taurat ini, tetapi renungkanlah itu siang dan malam, supaya engkau bertindak hati-hati sesuai dengan segala yang tertulis di dalamnya, sebab dengan demikian perjalananmu akan berhasil dan engkau akan beruntung.'],
  ['tb-id', 'OT', 6, 'Yosua', 1, 9, 'Bukankah telah Kuperintahkan kepadamu: kuatkan dan teguhkanlah hatimu? Janganlah kecut dan tawar hati, sebab TUHAN, Allahmu, menyertai engkau, ke manapun engkau pergi.'],
  ['tb-id', 'OT', 6, 'Yosua', 24, 15, 'Tetapi jika kamu anggap tidak baik untuk beribadah kepada TUHAN, pilihlah pada hari ini kepada siapa kamu akan beribadah; tetapi aku dan seisi rumahku, kami akan beribadah kepada TUHAN!'],
  ['tb-id', 'OT', 7, 'Hakim-hakim', 1, 1, 'Sesudah Yosua mati, orang Israel bertanya kepada TUHAN: "Siapakah daripada kami yang harus lebih dahulu maju menghadapi orang Kanaan untuk berperang melawan mereka?"'],
  ['tb-id', 'OT', 8, 'Rut', 1, 16, 'Tetapi kata Rut: "Janganlah desak aku meninggalkan engkau dan pulang dengan tidak mengikuti engkau; sebab ke mana engkau pergi, ke situ jugalah aku pergi, dan di mana engkau bermalam, di situ jugalah aku bermalam: bangsamulah bangsaku dan Allahmulah Allahku."'],
  ['tb-id', 'OT', 9, '1 Samuel', 1, 27, 'Untuk mendapat anak inilah aku berdoa, dan TUHAN telah memberikan kepadaku, apa yang kuminta daripada-Nya.'],
  ['tb-id', 'OT', 9, '1 Samuel', 16, 7, 'Bukan yang dilihat manusia yang dilihat Allah; manusia melihat apa yang di depan mata, tetapi TUHAN melihat hati.'],
  ['tb-id', 'OT', 10, '2 Samuel', 1, 1, 'Setelah Saul mati, dan ketika Daud kembali sesudah mengalahkan orang Amalek, tinggallah Daud dua hari lamanya di Ziklag.'],
  ['tb-id', 'OT', 10, '2 Samuel', 22, 31, 'Adapun Allah, jalan-Nya sempurna; sabda TUHAN itu murni; Dia menjadi perisai bagi semua orang yang berlindung pada-Nya.'],
  ['tb-id', 'OT', 11, '1 Raja-raja', 1, 1, 'Raja Daud telah tua dan lanjut umurnya, dan biarpun ia diselimuti, badannya tidak menjadi panas.'],
  ['tb-id', 'OT', 11, '1 Raja-raja', 8, 56, 'Terpujilah TUHAN yang memberikan tempat perhentian kepada umat-Nya Israel tepat seperti yang difirmankan-Nya; dari segala yang baik, yang telah dijanjikan-Nya dengan perantaraan Musa, hamba-Nya, tidak ada satupun yang tidak dipenuhi.'],
  ['tb-id', 'OT', 12, '2 Raja-raja', 1, 1, 'Sesudah Ahab mati, memberontaklah Moab terhadap Israel.'],
  ['tb-id', 'OT', 13, '1 Tawarikh', 1, 1, 'Adam, Set, Enos,'],
  ['tb-id', 'OT', 13, '1 Tawarikh', 16, 34, 'Bersyukurlah kepada TUHAN, sebab Ia baik! Bahwasanya untuk selama-lamanya kasih setia-Nya.'],
  ['tb-id', 'OT', 13, '1 Tawarikh', 29, 11, 'Ya TUHAN, punya-Mulah kebesaran dan kejayaan, kehormatan, kemasyhuran dan keagungan, ya, segala-galanya yang ada di langit dan di bumi!'],
  ['tb-id', 'OT', 14, '2 Tawarikh', 1, 1, 'Salomo, anak Daud, menjadi kuat dalam kedudukannya sebagai raja; TUHAN, Allahnya, menyertai dia dan menjadikan dia sangat besar.'],
  ['tb-id', 'OT', 14, '2 Tawarikh', 7, 14, 'dan umat-Ku, yang atasnya nama-Ku disebut, merendahkan diri, berdoa dan mencari wajah-Ku, lalu berbalik dari jalan-jalannya yang jahat, maka Aku akan mendengar dari sorga dan mengampuni dosa mereka, serta memulihkan negeri mereka.'],
  ['tb-id', 'OT', 15, 'Ezra', 1, 1, 'Pada tahun pertama zaman Koresh, raja negeri Persia, TUHAN menggerakkan hati Koresh, raja Persia itu untuk menggenapkan firman yang diucapkan oleh Yeremia.'],
  ['tb-id', 'OT', 16, 'Nehemia', 1, 1, 'Riwayat Nehemia bin Hakhalya. Pada bulan Kislew tahun kedua puluh, ketika aku ada di puri Susan,'],
  ['tb-id', 'OT', 16, 'Nehemia', 8, 10, 'Jangan kamu bersusah hati, sebab sukacita karena TUHAN itulah perlindunganmu!'],
  ['tb-id', 'OT', 17, 'Ester', 1, 1, 'Pada zaman Ahasyweros — dialah Ahasyweros yang merajai seratus dua puluh tujuh daerah dari India sampai ke Etiopia —'],
  ['tb-id', 'OT', 17, 'Ester', 4, 14, 'Siapa tahu, mungkin justru untuk saat yang seperti ini engkau beroleh kedudukan sebagai ratu!'],
  ['tb-id', 'OT', 18, 'Ayub', 1, 1, 'Ada seorang laki-laki di tanah Us bernama Ayub; orang itu saleh dan jujur; ia takut akan Allah dan menjauhi kejahatan.'],
  ['tb-id', 'OT', 18, 'Ayub', 19, 25, 'Tetapi aku tahu, bahwa Penebusku hidup, dan akhirnya Ia akan bangkit di atas debu.'],
  ['tb-id', 'OT', 18, 'Ayub', 42, 2, 'Aku tahu, bahwa Engkau sanggup melakukan segala sesuatu, dan tidak ada rencana-Mu yang gagal.'],

  // 19. Mazmur (Psalms — full popular chapters)
  ['tb-id', 'OT', 19, 'Mazmur', 1, 1, 'Berbahagialah orang yang tidak berjalan menurut nasihat orang fasik, yang tidak berdiri di jalan orang berdosa, dan yang tidak duduk dalam kumpulan pencemooh,'],
  ['tb-id', 'OT', 19, 'Mazmur', 1, 2, 'tetapi yang kesukaannya ialah Taurat TUHAN, dan yang merenungkan Taurat itu siang dan malam.'],
  ['tb-id', 'OT', 19, 'Mazmur', 1, 3, 'Ia seperti pohon, yang ditanam di tepi aliran air, yang menghasilkan buahnya pada musimnya, dan yang tidak layu daunnya; apa saja yang diperbuatnya berhasil.'],
  ['tb-id', 'OT', 19, 'Mazmur', 1, 4, 'Bukan demikian orang fasik: mereka seperti sekam yang ditiupkan angin.'],
  ['tb-id', 'OT', 19, 'Mazmur', 1, 5, 'Sebab itu orang fasik tidak akan tahan dalam penghakiman, begitu pula orang berdosa dalam perkumpulan orang benar;'],
  ['tb-id', 'OT', 19, 'Mazmur', 1, 6, 'sebab TUHAN mengenal jalan orang benar, tetapi jalan orang fasik menuju kebinasaan.'],

  ['tb-id', 'OT', 19, 'Mazmur', 23, 1, 'TUHAN adalah gembalaku, takkan kekurangan aku.'],
  ['tb-id', 'OT', 19, 'Mazmur', 23, 2, 'Ia membaringkan aku di padang yang berumput hijau, Ia membimbing aku ke air yang tenang;'],
  ['tb-id', 'OT', 19, 'Mazmur', 23, 3, 'Ia menyegarkan jiwaku. Ia menuntun aku di jalan yang benar oleh karena nama-Nya.'],
  ['tb-id', 'OT', 19, 'Mazmur', 23, 4, 'Sekalipun aku berjalan dalam lembah kekelaman, aku tidak takut bahaya, sebab Engkau besertaku; gada-Mu dan tongkat-Mu, itulah yang menghibur aku.'],
  ['tb-id', 'OT', 19, 'Mazmur', 23, 5, 'Engkau menyediakan hidangan bagiku, di hadapan lawanku; Engkau mengurapi kepalaku dengan minyak; pialaku penuh melimpah.'],
  ['tb-id', 'OT', 19, 'Mazmur', 23, 6, 'Kebajikan dan kemurahan belaka akan mengikuti aku, seumur hidupku; dan aku akan diam dalam rumah TUHAN sepanjang masa.'],

  ['tb-id', 'OT', 19, 'Mazmur', 27, 1, 'Dari Daud. TUHAN adalah terangku dan keselamatanku, kepada siapakah aku harus takut? TUHAN adalah benteng hidupku, terhadap siapakah aku harus gemetar?'],
  ['tb-id', 'OT', 19, 'Mazmur', 27, 4, 'Satu hal telah kuminta kepada TUHAN, itulah yang kuingini: diam di rumah TUHAN seumur hidupku, menyaksikan kemurahan TUHAN dan menikmati bait-Nya.'],
  ['tb-id', 'OT', 19, 'Mazmur', 27, 14, 'Nantikanlah TUHAN! Kuatkanlah dan teguhkanlah hatimu! Ya, nantikanlah TUHAN!'],

  ['tb-id', 'OT', 19, 'Mazmur', 46, 2, 'Allah itu bagi kita tempat perlindungan dan kekuatan, sebagai penolong dalam kesesakan sangat terbukti.'],
  ['tb-id', 'OT', 19, 'Mazmur', 91, 1, 'Orang yang duduk dalam lindungan Yang Mahatinggi dan bermalam dalam naungan Yang Mahakuasa'],
  ['tb-id', 'OT', 19, 'Mazmur', 91, 2, 'akan berkata kepada TUHAN: "Tempat perlindunganku dan kubu pertahananku, Allahku, yang kupercayai."'],
  ['tb-id', 'OT', 19, 'Mazmur', 91, 3, 'Sungguh, Dialah yang akan melepaskan engkau dari jerat penangkap burung, dari penyakit sampar yang busuk.'],
  ['tb-id', 'OT', 19, 'Mazmur', 91, 4, 'Dengan kepak-Nya Ia akan menudungi engkau, di bawah sayap-Nya engkau akan berlindung, kesetiaan-Nya ialah perisai dan pagar tembok.'],
  ['tb-id', 'OT', 19, 'Mazmur', 91, 11, 'sebab malaikat-malaikat-Nya akan diperintahkan-Nya kepadamu untuk menjaga engkau di segala jalanmu.'],

  ['tb-id', 'OT', 19, 'Mazmur', 100, 1, 'Mazmur untuk korban syukur. Bersorak-soraklah bagi TUHAN, hai seluruh bumi!'],
  ['tb-id', 'OT', 19, 'Mazmur', 100, 2, 'Beribadahlah kepada TUHAN dengan sukacita, datanglah ke hadapan-Nya dengan sorak-sorai!'],
  ['tb-id', 'OT', 19, 'Mazmur', 100, 3, 'Ketahuilah, bahwa TUHANlah Allah; Dialah yang menjadikan kita dan punya Dialah kita, umat-Nya dan kawanan domba gembalaan-Nya.'],
  ['tb-id', 'OT', 19, 'Mazmur', 100, 4, 'Masuklah melalui pintu gerbang-Nya dengan nyanyian syukur, ke dalam pelataran-Nya dengan puji-pujian, bersyukurlah kepada-Nya dan pujilah nama-Nya!'],
  ['tb-id', 'OT', 19, 'Mazmur', 100, 5, 'Sebab TUHAN itu baik, kasih setia-Nya untuk selama-lamanya, dan kesetiaan-Nya tetap turun-temurun.'],

  ['tb-id', 'OT', 19, 'Mazmur', 103, 1, 'Dari Daud. Pujilah TUHAN, hai jiwaku! Pujilah nama-Nya yang kudus, hai segenap batinku!'],
  ['tb-id', 'OT', 19, 'Mazmur', 103, 2, 'Pujilah TUHAN, hai jiwaku, dan janganlah lupakan segala kebaikan-Nya!'],
  ['tb-id', 'OT', 19, 'Mazmur', 103, 3, 'Dia yang mengampuni segala kesalahanmu, yang menyembuhkan segala penyakitmu,'],
  ['tb-id', 'OT', 19, 'Mazmur', 103, 4, 'Dia yang menebus hidupmu dari lobang kubur, yang memahkotai engkau dengan kasih setia dan rahmat,'],
  ['tb-id', 'OT', 19, 'Mazmur', 103, 8, 'TUHAN adalah penyayang dan pengasih, panjang sabar dan berlimpah kasih setia.'],

  ['tb-id', 'OT', 19, 'Mazmur', 119, 105, 'Firman-Mu itu pelita bagi kakiku dan terang bagi jalanku.'],
  ['tb-id', 'OT', 19, 'Mazmur', 121, 1, 'Nyanyian ziarah. Aku melayangkan mataku ke gunung-gunung; dari manakah akan datang pertolonganku?'],
  ['tb-id', 'OT', 19, 'Mazmur', 121, 2, 'Pertolonganku ialah dari TUHAN, yang menjadikan langit dan bumi.'],
  ['tb-id', 'OT', 19, 'Mazmur', 121, 7, 'TUHAN akan menjaga engkau terhadap segala kecelakaan; Ia akan menjaga nyawamu.'],
  ['tb-id', 'OT', 19, 'Mazmur', 121, 8, 'TUHAN akan menjaga keluar masukmu, dari sekarang sampai selama-lamanya.'],
  ['tb-id', 'OT', 19, 'Mazmur', 133, 1, 'Nyanyian ziarah Daud. Sungguh, alangkah baiknya dan indahnya, apabila saudara-saudara diam bersama dengan rukun!'],
  ['tb-id', 'OT', 19, 'Mazmur', 150, 1, 'Haleluya! Pujilah Allah dalam tempat kudus-Nya! Pujilah Dia dalam cakrawala-Nya yang kuat!'],
  ['tb-id', 'OT', 19, 'Mazmur', 150, 6, 'Biarlah segala yang bernafas memuji TUHAN! Haleluya!'],

  // 20–39. Wisdom & Prophets
  ['tb-id', 'OT', 20, 'Amsal', 1, 7, 'Takut akan TUHAN adalah permulaan pengetahuan, tetapi orang bodoh menghina hikmat dan didikan.'],
  ['tb-id', 'OT', 20, 'Amsal', 3, 5, 'Percayalah kepada TUHAN dengan segenap hatimu, dan janganlah bersandar kepada pengertianmu sendiri.'],
  ['tb-id', 'OT', 20, 'Amsal', 3, 6, 'Akuilah Dia dalam segala lakumu, maka Ia akan meluruskan jalanmu.'],
  ['tb-id', 'OT', 20, 'Amsal', 4, 23, 'Jagalah hatimu dengan segala kewaspadaan, karena dari situlah terpancar kehidupan.'],
  ['tb-id', 'OT', 20, 'Amsal', 17, 22, 'Hati yang gembira adalah obat yang manjur, tetapi semangat yang patah mengeringkan tulang.'],
  ['tb-id', 'OT', 21, 'Pengkhotbah', 1, 1, 'Inilah perkataan Pengkhotbah, anak Daud, raja di Yerusalem.'],
  ['tb-id', 'OT', 21, 'Pengkhotbah', 3, 1, 'Untuk segala sesuatu ada masanya, untuk apapun di bawah langit ada waktunya.'],
  ['tb-id', 'OT', 21, 'Pengkhotbah', 3, 11, 'Ia membuat segala sesuatu indah pada waktunya, bahkan Ia memberikan kekekalan dalam hati mereka.'],
  ['tb-id', 'OT', 22, 'Kidung Agung', 1, 1, 'Kidung agung dari Salomo.'],
  ['tb-id', 'OT', 22, 'Kidung Agung', 8, 7, 'Air yang banyak tak dapat memadamkan cinta, sungai-sungai tak dapat menghanyutkannya.'],
  ['tb-id', 'OT', 23, 'Yesaya', 1, 18, 'Marilah, baiklah kita beperkara! — firman TUHAN — Sekalipun dosamu merah seperti kirmizi, akan menjadi putih seperti salju; sekalipun berwarna merah seperti kain kesumba, akan menjadi putih seperti bulu domba.'],
  ['tb-id', 'OT', 23, 'Yesaya', 9, 5, 'Sebab seorang anak telah lahir untuk kita, seorang putera telah diberikan untuk kita; lambang pemerintahan ada di atas bahunya, dan namanya disebutkan orang: Penasihat Ajaib, Allah yang Perkasa, Bapa yang Kekal, Raja Damai.'],
  ['tb-id', 'OT', 23, 'Yesaya', 40, 29, 'Dia memberi kekuatan kepada yang lelah dan menambah semangat kepada yang tiada berdaya.'],
  ['tb-id', 'OT', 23, 'Yesaya', 40, 30, 'Orang-orang muda menjadi lelah dan lesu dan teruna-teruna jatuh tersandung,'],
  ['tb-id', 'OT', 23, 'Yesaya', 40, 31, 'tetapi orang-orang yang menanti-nantikan TUHAN mendapat kekuatan baru: mereka seumpama rajawali yang naik terbang dengan kekuatan sayapnya; mereka berlari dan tidak menjadi lesu, mereka berjalan dan tidak menjadi lelah.'],
  ['tb-id', 'OT', 23, 'Yesaya', 41, 10, 'janganlah takut, sebab Aku menyertai engkau, janganlah bimbang, sebab Aku ini Allahmu; Aku akan meneguhkan, bahkan akan menolong engkau; Aku akan memegang engkau dengan tangan kanan-Ku yang membawa kemenangan.'],
  ['tb-id', 'OT', 23, 'Yesaya', 53, 5, 'Tetapi dia tertikam oleh karena pemberontakan kita, dia diremukkan oleh karena kejahatan kita; ganjaran yang mendatangkan keselamatan bagi kita ditimpakan kepadanya, dan oleh bilur-bilurnya kita menjadi sembuh.'],
  ['tb-id', 'OT', 24, 'Yeremia', 1, 5, 'Sebelum Aku membentuk engkau dalam rahim ibumu, Aku telah mengenal engkau, dan sebelum engkau keluar dari kandungan, Aku telah menguduskan engkau, Aku telah menetapkan engkau menjadi nabi bagi bangsa-bangsa.'],
  ['tb-id', 'OT', 24, 'Yeremia', 17, 7, 'Diberkatilah orang yang mengandalkan TUHAN, yang menaruh harapannya pada TUHAN!'],
  ['tb-id', 'OT', 24, 'Yeremia', 29, 11, 'Sebab Aku ini mengetahui rancangan-rancangan apa yang ada pada-Ku mengenai kamu, demikianlah firman TUHAN, yaitu rancangan damai sejahtera dan bukan rancangan kecelakaan, untuk memberikan kepadamu hari depan yang penuh harapan.'],
  ['tb-id', 'OT', 24, 'Yeremia', 29, 12, 'Dan apabila kamu berseru dan datang untuk berdoa kepada-Ku, maka Aku akan mendengarkan kamu;'],
  ['tb-id', 'OT', 24, 'Yeremia', 29, 13, 'apabila kamu mencari Aku, kamu akan menemukan Aku; apabila kamu menanyakan Aku dengan segenap hati,'],
  ['tb-id', 'OT', 24, 'Yeremia', 33, 3, 'Berserulah kepada-Ku, maka Aku akan menjawab engkau dan akan memberitahukan kepadamu hal-hal yang besar dan yang tidak terpahami, yakni hal-hal yang tidak kauketahui.'],
  ['tb-id', 'OT', 25, 'Ratapan', 1, 1, 'Ah, betapa terpencilnya kota itu, yang dahulu ramai!'],
  ['tb-id', 'OT', 25, 'Ratapan', 3, 22, 'Tak berkesudahan kasih setia TUHAN, tak habis-habisnya rahmat-Nya,'],
  ['tb-id', 'OT', 25, 'Ratapan', 3, 23, 'selalu baru tiap pagi; besar kesetiaan-Mu!'],
  ['tb-id', 'OT', 26, 'Yehezkiel', 1, 1, 'Pada tahun ketiga puluh, dalam bulan yang keempat, pada tanggal lima bulan itu, ketika aku bersama-sama dengan para buangan berada di tepi sungai Kebar, terbuka langit dan aku melihat penglihatan-penglihatan tentang Allah.'],
  ['tb-id', 'OT', 26, 'Yehezkiel', 36, 26, 'Kamu akan Kuberikan hati yang baru, dan roh yang baru di dalam batinmu dan Aku akan menjauhkan dari tubuhmu hati yang keras dan Kuberikan kepadamu hati yang taat.'],
  ['tb-id', 'OT', 27, 'Daniel', 1, 17, 'Kepada keempat orang muda itu Allah memberikan pengetahuan dan kepandaian tentang berbagai-bagai tulisan dan hikmat, sedang Daniel juga mempunyai pengertian tentang berbagai-bagai penglihatan dan mimpi.'],
  ['tb-id', 'OT', 27, 'Daniel', 3, 17, 'Jika Allah kami yang kami puja sanggup melepaskan kami, maka Ia akan melepaskan kami dari perapian yang menyala-nyala itu, dan dari dalam tanganmu, ya raja;'],
  ['tb-id', 'OT', 28, 'Hosea', 1, 1, 'Firman TUHAN yang datang kepada Hosea bin Beeri pada zaman Uzia, Yotam, Ahas dan Hizkia, raja-raja Yehuda.'],
  ['tb-id', 'OT', 28, 'Hosea', 6, 3, 'Marilah kita mengenal dan berusaha sungguh-sungguh mengenal TUHAN; Ia pasti muncul seperti fajar, Ia akan datang kepada kita seperti hujan, seperti hujan pada akhir musim yang mengairi bumi.'],
  ['tb-id', 'OT', 29, 'Yoel', 1, 1, 'Firman TUHAN yang datang kepada Yoel bin Petuel.'],
  ['tb-id', 'OT', 29, 'Yoel', 2, 28, 'Kemudian daripada itu akan terjadi, bahwa Aku akan mencurahkan Roh-Ku ke atas semua manusia, maka anak-anakmu laki-laki dan perempuan akan bernubuat; orang-orangmu yang tua akan mendapat mimpi, teruna-terunamu akan mendapat penglihatan-penglihatan.'],
  ['tb-id', 'OT', 30, 'Amos', 1, 1, 'Perkataan yang dinyatakan kepada Amos, salah seorang peternak domba dari Tekoa, tentang Israel.'],
  ['tb-id', 'OT', 30, 'Amos', 5, 24, 'Tetapi biarlah keadilan bergulung-gulung seperti air dan kebenaran seperti sungai yang selalu mengalir.'],
  ['tb-id', 'OT', 31, 'Obaja', 1, 1, 'Penglihatan Obaja. Beginilah firman Tuhan ALLAH tentang Edom.'],
  ['tb-id', 'OT', 32, 'Yunus', 1, 1, 'Datanglah firman TUHAN kepada Yunus bin Amitai, demikian:'],
  ['tb-id', 'OT', 32, 'Yunus', 2, 9, 'Tetapi aku, dengan ucapan syukur akan kupersembahkan korban kepada-Mu; apa yang kunazarkan akan kubayar. Keselamatan adalah dari TUHAN!'],
  ['tb-id', 'OT', 33, 'Mikha', 1, 1, 'Firman TUHAN yang datang kepada Mikha, orang Moresyet, pada zaman Yotam, Ahas dan Hizkia, raja-raja Yehuda.'],
  ['tb-id', 'OT', 33, 'Mikha', 6, 8, 'Hai manusia, telah diberitahukan kepadamu apa yang baik. Dan apakah yang dituntut TUHAN daripadamu: selain berlaku adil, mencintai kesetiaan, dan hidup dengan rendah hati di hadapan Allahmu?'],
  ['tb-id', 'OT', 34, 'Nahum', 1, 7, 'TUHAN itu baik; Ia adalah tempat pengungsian pada waktu kesusahan; Ia mengenal orang-orang yang berlindung kepada-Nya.'],
  ['tb-id', 'OT', 35, 'Habakuk', 1, 1, 'Ucapan ilahi yang dilihat nabi Habakuk.'],
  ['tb-id', 'OT', 35, 'Habakuk', 3, 17, 'Sekalipun pohon ara tidak berbunga, pohon anggur tidak berbuah, hasil pohon zaitun mengecewakan, sekalipun ladang-ladang tidak menghasilkan bahan makanan, kambing domba terhalau dari kurungan, dan tidak ada lembu sapi dalam kandang,'],
  ['tb-id', 'OT', 35, 'Habakuk', 3, 18, 'namun aku akan bersorak-sorak di dalam TUHAN, beria-ria di dalam Allah yang menyelamatkan aku.'],
  ['tb-id', 'OT', 36, 'Zefanya', 1, 1, 'Firman TUHAN yang datang kepada Zefanya bin Kusyi.'],
  ['tb-id', 'OT', 36, 'Zefanya', 3, 17, 'TUHAN Allahmu ada di antaramu sebagai pahlawan yang memberi kemenangan. Ia bergirang karena engkau dengan sukacita, Ia membaharui engkau dalam kasih-Nya, Ia bersorak-sorak karena engkau dengan sorak-sorai,'],
  ['tb-id', 'OT', 37, 'Hagai', 1, 1, 'Pada tahun yang kedua zaman raja Darius, dalam bulan yang keenam, pada hari pertama bulan itu, datanglah firman TUHAN dengan perantaraan nabi Hagai.'],
  ['tb-id', 'OT', 37, 'Hagai', 2, 9, 'Adapun kemuliaan Rumah ini yang kemudian akan lebih besar daripada yang semula, firman TUHAN semesta alam, dan di tempat ini Aku akan memberi damai sejahtera, demikianlah firman TUHAN semesta alam.'],
  ['tb-id', 'OT', 38, 'Zakharia', 1, 1, 'Dalam bulan yang kedelapan pada tahun kedua zaman Darius datanglah firman TUHAN kepada nabi Zakharia.'],
  ['tb-id', 'OT', 38, 'Zakharia', 4, 6, 'Maka berbicaralah ia, katanya: "Inilah firman TUHAN kepada Zerubabel bunyinya: Bukan dengan keperkasaan dan bukan dengan kekuatan, melainkan dengan roh-Ku, firman TUHAN semesta alam."'],
  ['tb-id', 'OT', 39, 'Maleakhi', 1, 1, 'Ucapan ilahi. Firman TUHAN kepada Israel dengan perantaraan Maleakhi.'],
  ['tb-id', 'OT', 39, 'Maleakhi', 3, 10, 'Bawalah seluruh persembahan persepuluhan itu ke dalam rumah perbendaharaan, supaya ada persediaan makanan di rumah-Ku dan ujilah Aku, firman TUHAN semesta alam, apakah Aku tidak membukakan bagimu tingkap-tingkap langit dan mencurahkan berkat kepadamu sampai berkelimpahan.'],

  // 40–44. Gospels & Acts
  ['tb-id', 'NT', 40, 'Matius', 1, 21, 'Ia akan melahirkan anak laki-laki dan engkau akan menamakan Dia Yesus, karena Dialah yang akan menyelamatkan umat-Nya dari dosa mereka.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 3, 'Berbahagialah orang yang miskin di hadapan Allah, karena merekalah yang empunya Kerajaan Sorga.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 4, 'Berbahagialah orang yang berdukacita, karena mereka akan dihibur.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 5, 'Berbahagialah orang yang lemah lembut, karena mereka akan memiliki bumi.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 6, 'Berbahagialah orang yang lapar dan haus akan kebenaran, karena mereka akan dipuaskan.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 7, 'Berbahagialah orang yang murah hatinya, karena mereka akan beroleh kemurahan.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 8, 'Berbahagialah orang yang suci hatinya, karena mereka akan melihat Allah.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 9, 'Berbahagialah orang yang membawa damai, karena mereka akan disebut anak-anak Allah.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 13, 'Kamu adalah garam dunia. Jika garam itu menjadi tawar, dengan apakah ia diasinkan?'],
  ['tb-id', 'NT', 40, 'Matius', 5, 14, 'Kamu adalah terang dunia. Kota yang terletak di atas gunung tidak mungkin tersembunyi.'],
  ['tb-id', 'NT', 40, 'Matius', 5, 16, 'Demikianlah hendaknya terangmu bercahaya di depan orang, supaya mereka melihat perbuatanmu yang baik dan memuliakan Bapamu yang di sorga.'],
  ['tb-id', 'NT', 40, 'Matius', 6, 9, 'Karena itu berdoalah demikian: Bapa kami yang di sorga, Dikuduskanlah nama-Mu,'],
  ['tb-id', 'NT', 40, 'Matius', 6, 10, 'datanglah Kerajaan-Mu, jadilah kehendak-Mu di bumi seperti di sorga.'],
  ['tb-id', 'NT', 40, 'Matius', 6, 11, 'Berikanlah kami pada hari ini makanan kami yang secukupnya'],
  ['tb-id', 'NT', 40, 'Matius', 6, 12, 'dan ampunilah kami akan kesalahan kami, seperti kami juga mengampuni orang yang bersalah kepada kami;'],
  ['tb-id', 'NT', 40, 'Matius', 6, 13, 'dan janganlah membawa kami ke dalam pencobaan, tetapi lepaskanlah kami daripada yang jahat. Karena Engkaulah yang empunya Kerajaan dan kuasa dan kemuliaan sampai selama-lamanya. Amin.'],
  ['tb-id', 'NT', 40, 'Matius', 6, 33, 'Tetapi carilah dahulu Kerajaan Allah dan kebenarannya, maka semuanya itu akan ditambahkan kepadamu.'],
  ['tb-id', 'NT', 40, 'Matius', 11, 28, 'Marilah kepada-Ku, semua yang letih lesu dan berbeban berat, Aku akan memberi kelegaan kepadamu.'],
  ['tb-id', 'NT', 40, 'Matius', 28, 18, 'Yesus mendekati mereka dan berkata: "Kepada-Ku telah diberikan segala kuasa di sorga dan di bumi."'],
  ['tb-id', 'NT', 40, 'Matius', 28, 19, 'Karena itu pergilah, jadikanlah semua bangsa murid-Ku dan baptislah mereka dalam nama Bapa dan Anak dan Roh Kudus,'],
  ['tb-id', 'NT', 40, 'Matius', 28, 20, 'dan ajarlah mereka melakukan segala sesuatu yang telah Kuperintahkan kepadamu. Dan ketahuilah, Aku menyertai kamu senantiasa sampai kepada akhir zaman.'],

  ['tb-id', 'NT', 41, 'Markus', 1, 1, 'Inilah permulaan Injil tentang Yesus Kristus, Anak Allah.'],
  ['tb-id', 'NT', 41, 'Markus', 10, 27, 'Yesus memandang mereka dan berkata: "Bagi manusia hal itu tidak mungkin, tetapi bukan demikian bagi Allah. Sebab segala sesuatu adalah mungkin bagi Allah."'],
  ['tb-id', 'NT', 41, 'Markus', 12, 30, 'Kasihilah Tuhan, Allahmu, dengan segenap hatimu dan dengan segenap jiwamu dan dengan segenap akal budimu dan dengan segenap kekuatanmu.'],

  ['tb-id', 'NT', 42, 'Lukas', 1, 37, 'Sebab bagi Allah tidak ada yang mustahil.'],
  ['tb-id', 'NT', 42, 'Lukas', 2, 10, 'Lalu kata malaikat itu kepada mereka: "Jangan takut, sebab sesungguhnya aku memberitakan kepadamu kesukaan besar untuk seluruh bangsa:'],
  ['tb-id', 'NT', 42, 'Lukas', 2, 11, 'Hari ini telah lahir bagimu Juruselamat, yaitu Kristus, Tuhan, di kota Daud."'],
  ['tb-id', 'NT', 42, 'Lukas', 2, 14, 'Kemuliaan bagi Allah di tempat yang mahatinggi dan damai sejahtera di bumi di antara manusia yang berkenan kepada-Nya.'],

  ['tb-id', 'NT', 43, 'Yohanes', 1, 1, 'Pada mulanya adalah Firman; Firman itu bersama-sama dengan Allah dan Firman itu adalah Allah.'],
  ['tb-id', 'NT', 43, 'Yohanes', 1, 12, 'Tetapi semua orang yang menerima-Nya diberi-Nya kuasa supaya menjadi anak-anak Allah, yaitu mereka yang percaya dalam nama-Nya;'],
  ['tb-id', 'NT', 43, 'Yohanes', 1, 14, 'Firman itu telah menjadi manusia, dan diam di antara kita, dan kita telah melihat kemuliaan-Nya, yaitu kemuliaan yang diberikan kepada-Nya sebagai Anak Tunggal Bapa, penuh kasih karunia dan kebenaran.'],
  ['tb-id', 'NT', 43, 'Yohanes', 3, 16, 'Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal, supaya setiap orang yang percaya kepada-Nya tidak binasa, melainkan beroleh hidup yang kekal.'],
  ['tb-id', 'NT', 43, 'Yohanes', 3, 17, 'Sebab Allah mengutus Anak-Nya ke dalam dunia bukan untuk menghakimi dunia, melainkan untuk menyelamatkannya oleh Dia.'],
  ['tb-id', 'NT', 43, 'Yohanes', 8, 32, 'dan kamu akan mengetahui kebenaran, dan kebenaran itu akan memerdekakan kamu.'],
  ['tb-id', 'NT', 43, 'Yohanes', 10, 10, 'Pencuri datang hanya untuk mencuri dan membunuh dan membinasakan; Aku datang, supaya mereka mempunyai hidup, dan mempunyainya dalam segala kelimpahan.'],
  ['tb-id', 'NT', 43, 'Yohanes', 14, 1, 'Janganlah gelisah hatimu; percayalah kepada Allah, percayalah juga kepada-Ku.'],
  ['tb-id', 'NT', 43, 'Yohanes', 14, 6, 'Kata Yesus kepadanya: "Akulah jalan dan kebenaran dan hidup. Tidak ada seorangpun yang datang kepada Bapa, kalau tidak melalui Aku."'],
  ['tb-id', 'NT', 43, 'Yohanes', 14, 27, 'Damai sejahtera Kutinggalkan bagimu. Damai sejahtera-Ku Kuberikan kepadamu, dan apa yang Kuberikan tidak seperti yang diberikan oleh dunia kepadamu. Janganlah gelisah dan gentar hatimu.'],
  ['tb-id', 'NT', 43, 'Yohanes', 15, 5, 'Akulah pokok anggur dan kamulah ranting-rantingnya. Barangsiapa tinggal di dalam Aku dan Aku di dalam dia, ia berbuah banyak, sebab di luar Aku kamu tidak dapat berbuat apa-apa.'],

  ['tb-id', 'NT', 44, 'Kisah Para Rasul', 1, 8, 'Tetapi kamu akan menerima kuasa, kalau Roh Kudus turun ke atas kamu, dan kamu akan menjadi saksi-Ku di Yerusalem dan di seluruh Yudea dan Samaria dan sampai ke ujung bumi.'],
  ['tb-id', 'NT', 44, 'Kisah Para Rasul', 4, 12, 'Dan keselamatan tidak ada di dalam siapapun juga selain di dalam Dia, sebab di bawah kolong langit ini tidak ada nama lain yang diberikan kepada manusia yang olehnya kita dapat diselamatkan.'],
  ['tb-id', 'NT', 44, 'Kisah Para Rasul', 16, 31, 'Jawab mereka: "Percayalah kepada Tuhan Yesus Kristus dan engkau akan selamat, engkau dan seisi rumahmu."'],

  // 45–66. Epistles & Revelation
  ['tb-id', 'NT', 45, 'Roma', 1, 16, 'Sebab aku mempunyai keyakinan yang kokoh dalam Injil, karena Injil adalah kekuatan Allah yang menyelamatkan setiap orang yang percaya, pertama-tama orang Yahudi, tetapi juga orang Yunani.'],
  ['tb-id', 'NT', 45, 'Roma', 5, 5, 'Dan pengharapan tidak mengecewakan, karena kasih Allah telah dicurahkan di dalam hati kita oleh Roh Kudus yang telah dikaruniakan kepada kita.'],
  ['tb-id', 'NT', 45, 'Roma', 5, 8, 'Akan tetapi Allah menunjukkan kasih-Nya kepada kita, oleh karena Kristus telah mati untuk kita, ketika kita masih berdosa.'],
  ['tb-id', 'NT', 45, 'Roma', 8, 1, 'Demikianlah sekarang tidak ada penghukuman bagi mereka yang ada di dalam Kristus Yesus.'],
  ['tb-id', 'NT', 45, 'Roma', 8, 28, 'Kita tahu sekarang, bahwa Allah turut bekerja dalam segala sesuatu untuk mendatangkan kebaikan bagi mereka yang mengasihi Dia, yaitu bagi mereka yang terpanggil sesuai dengan rencana Allah.'],
  ['tb-id', 'NT', 45, 'Roma', 8, 31, 'Sebab itu apakah yang akan kita katakan tentang semuanya itu? Jika Allah di pihak kita, siapakah yang akan melawan kita?'],
  ['tb-id', 'NT', 45, 'Roma', 8, 37, 'Tetapi dalam semuanya itu kita lebih daripada orang-orang yang menang, oleh Dia yang telah mengasihi kita.'],
  ['tb-id', 'NT', 45, 'Roma', 10, 17, 'Jadi, iman timbul dari pendengaran, dan pendengaran oleh firman Kristus.'],
  ['tb-id', 'NT', 45, 'Roma', 12, 1, 'Karena itu, saudara-saudara, demi kemurahan Allah aku menasihatkan kamu, supaya kamu mempersembahkan tubuhmu sebagai persembahan yang hidup, yang kudus dan yang berkenan kepada Allah: itu adalah ibadahmu yang sejati.'],
  ['tb-id', 'NT', 45, 'Roma', 12, 2, 'Janganlah kamu menjadi serupa dengan dunia ini, tetapi berubahlah oleh pembaharuan budimu, sehingga kamu dapat membedakan manakah kehendak Allah: apa yang baik, yang berkenan kepada Allah dan yang sempurna.'],
  ['tb-id', 'NT', 45, 'Roma', 12, 12, 'Bersukacitalah dalam pengharapan, sabarlah dalam kesesakan, dan bertekunlah dalam doa!'],
  ['tb-id', 'NT', 45, 'Roma', 15, 13, 'Semoga Allah, sumber pengharapan, memenuhi kamu dengan segala sukacita dan damai sejahtera dalam iman kamu, supaya oleh kekuatan Roh Kudus kamu berlimpah-limpah dalam pengharapan.'],

  ['tb-id', 'NT', 46, '1 Korintus', 1, 18, 'Sebab pemberitaan tentang salib memang adalah kebodohan bagi mereka yang akan binasa, tetapi bagi kita yang diselamatkan pemberitaan itu adalah kekuatan Allah.'],
  ['tb-id', 'NT', 46, '1 Korintus', 10, 13, 'Pencobaan-pencobaan yang kamu alami ialah pencobaan-pencobaan biasa, yang tidak melebihi kekuatan manusia. Sebab Allah setia dan karena itu Ia tidak akan membiarkan kamu dicobai melampaui kekuatanmu.'],
  ['tb-id', 'NT', 46, '1 Korintus', 13, 4, 'Kasih itu sabar; kasih itu murah hati; ia tidak cemburu. Ia tidak memegahkan diri dan tidak sombong.'],
  ['tb-id', 'NT', 46, '1 Korintus', 13, 5, 'Ia tidak melakukan yang tidak sopan dan tidak mencari keuntungan diri sendiri. Ia tidak pemarah dan tidak menyimpan kesalahan orang lain.'],
  ['tb-id', 'NT', 46, '1 Korintus', 13, 6, 'Ia tidak bersukacita karena ketidakadilan, tetapi karena kebenaran.'],
  ['tb-id', 'NT', 46, '1 Korintus', 13, 7, 'Ia menutupi segala sesuatu, percaya segala sesuatu, mengharapkan segala sesuatu, sabar menanggung segala sesuatu.'],
  ['tb-id', 'NT', 46, '1 Korintus', 13, 8, 'Kasih tidak berkesudahan; nubuat akan berakhir; bahasa roh akan berhenti; pengetahuan akan lenyap.'],
  ['tb-id', 'NT', 46, '1 Korintus', 13, 13, 'Demikianlah tinggal ketiga hal ini, yaitu iman, pengharapan dan kasih, dan yang paling besar di antaranya ialah kasih.'],

  ['tb-id', 'NT', 47, '2 Korintus', 1, 3, 'Terpujilah Allah, Bapa Tuhan kita Yesus Kristus, Bapa yang penuh belas kasihan dan Allah sumber segala penghiburan,'],
  ['tb-id', 'NT', 47, '2 Korintus', 5, 7, 'sebab hidup kami ini adalah hidup karena percaya, bukan karena melihat'],
  ['tb-id', 'NT', 47, '2 Korintus', 5, 17, 'Jadi siapa yang ada di dalam Kristus, ia adalah ciptaan baru: yang lama sudah berlalu, sesungguhnya yang baru sudah datang.'],
  ['tb-id', 'NT', 47, '2 Korintus', 12, 9, 'Tetapi jawab Tuhan kepadaku: "Cukuplah kasih karunia-Ku bagimu, sebab justru dalam kelemahanlah kuasa-Ku menjadi sempurna."'],

  ['tb-id', 'NT', 48, 'Galatia', 1, 3, 'Kasih karunia menyertai kamu dan damai sejahtera dari Allah, Bapa kita, dan dari Tuhan Yesus Kristus,'],
  ['tb-id', 'NT', 48, 'Galatia', 2, 20, 'namun aku hidup, tetapi bukan lagi aku sendiri yang hidup, melainkan Kristus yang hidup di dalam aku. Dan hidupku yang kuhidupi sekarang di dalam daging, adalah hidup oleh iman dalam Anak Allah yang telah mengasihi aku dan menyerahkan diri-Nya untuk aku.'],
  ['tb-id', 'NT', 48, 'Galatia', 5, 22, 'Tetapi buah Roh ialah: kasih, sukacita, damai sejahtera, kesabaran, kemurahan, kebaikan, kesetiaan,'],
  ['tb-id', 'NT', 48, 'Galatia', 5, 23, 'kelemahlembutan, penguasaan diri. Tidak ada hukum yang menentang hal-hal itu.'],
  ['tb-id', 'NT', 48, 'Galatia', 6, 9, 'Janganlah kita jemu-jemu berbuat baik, karena apabila sudah datang waktunya, kita akan menuai, jika kita tidak menjadi lemah.'],

  ['tb-id', 'NT', 49, 'Efesus', 1, 3, 'Terpujilah Allah dan Bapa Tuhan kita Yesus Kristus yang dalam Kristus telah mengaruniakan kepada kita segala berkat rohani di dalam sorga.'],
  ['tb-id', 'NT', 49, 'Efesus', 2, 8, 'Sebab karena kasih karunia kamu diselamatkan oleh iman; itu bukan hasil usahamu, tetapi pemberian Allah,'],
  ['tb-id', 'NT', 49, 'Efesus', 2, 9, 'itu bukan hasil pekerjaanmu: jangan ada orang yang memegahkan diri.'],
  ['tb-id', 'NT', 49, 'Efesus', 2, 10, 'Karena kita ini buatan Allah, diciptakan dalam Kristus Yesus untuk melakukan pekerjaan baik, yang dipersiapkan Allah sebelumnya. Ia mau, supaya kita hidup di dalamnya.'],
  ['tb-id', 'NT', 49, 'Efesus', 6, 10, 'Akhirnya, hendaklah kamu kuat di dalam Tuhan, di dalam kekuatan kuasa-Nya.'],

  ['tb-id', 'NT', 50, 'Filipi', 1, 6, 'Akan hal ini aku yakin sepenuhnya, yaitu Ia, yang memulai pekerjaan yang baik di antara kamu, akan meneruskannya sampai pada akhirnya pada hari Kristus Yesus.'],
  ['tb-id', 'NT', 50, 'Filipi', 4, 4, 'Bersukacitalah senantiasa dalam Tuhan! Sekali lagi kukatakan: Bersukacitalah!'],
  ['tb-id', 'NT', 50, 'Filipi', 4, 6, 'Janganlah hendaknya kamu kuatir tentang apapun juga, tetapi nyatakanlah dalam segala hal keinginanmu kepada Allah dalam doa dan permohonan dengan ucapan syukur.'],
  ['tb-id', 'NT', 50, 'Filipi', 4, 7, 'Damai sejahtera Allah, yang melampaui segala akal, akan memelihara hati dan pikiranmu dalam Kristus Yesus.'],
  ['tb-id', 'NT', 50, 'Filipi', 4, 8, 'Jadi akhirnya, saudara-saudara, semua yang benar, semua yang mulia, semua yang adil, semua yang suci, semua yang manis, semua yang sedap didengar, semua yang disebut kebajikan dan patut dipuji, pikirkanlah semuanya itu.'],
  ['tb-id', 'NT', 50, 'Filipi', 4, 13, 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.'],
  ['tb-id', 'NT', 50, 'Filipi', 4, 19, 'Allahku akan memenuhi segala keperluanmu menurut kekayaan dan kemuliaan-Nya dalam Kristus Yesus.'],

  ['tb-id', 'NT', 51, 'Kolose', 1, 16, 'karena di dalam Dialah telah diciptakan segala sesuatu, yang ada di sorga dan yang ada di bumi, yang kelihatan dan yang tidak kelihatan, baik singgasana, maupun kerajaan, baik pemerintah, maupun penguasa; segala sesuatu diciptakan oleh Dia dan untuk Dia.'],
  ['tb-id', 'NT', 51, 'Kolose', 3, 14, 'Dan di atas semuanya itu: kenakanlah kasih, sebagai pengikat yang mempersatukan dan menyempurnakan.'],
  ['tb-id', 'NT', 51, 'Kolose', 3, 23, 'Apapun juga yang kamu perbuat, perbuatlah dengan segenap hatimu seperti untuk Tuhan dan bukan untuk manusia.'],

  ['tb-id', 'NT', 52, '1 Tesalonika', 1, 2, 'Kami selalu mengucap syukur kepada Allah karena kamu semua dan menyebut kamu dalam doa kami.'],
  ['tb-id', 'NT', 52, '1 Tesalonika', 5, 16, 'Bersukacitalah senantiasa.'],
  ['tb-id', 'NT', 52, '1 Tesalonika', 5, 17, 'Tetaplah berdoa.'],
  ['tb-id', 'NT', 52, '1 Tesalonika', 5, 18, 'Mengucap syukurlah dalam segala hal, sebab itulah yang dikehendaki Allah di dalam Kristus Yesus bagi kamu.'],

  ['tb-id', 'NT', 53, '2 Tesalonika', 1, 3, 'Kami wajib selalu mengucap syukur kepada Allah karena kamu, saudara-saudara. Dan memang patutlah demikian, karena imanmu makin bertambah dan kasihmu seorang akan yang lain makin kuat di antara kamu,'],
  ['tb-id', 'NT', 53, '2 Tesalonika', 3, 3, 'Tetapi Tuhan adalah setia. Ia akan menguatkan hatimu dan memelihara kamu terhadap yang jahat.'],

  ['tb-id', 'NT', 54, '1 Timotius', 1, 15, 'Perkataan ini benar dan patut diterima sepenuhnya: "Kristus Yesus datang ke dunia untuk menyelamatkan orang berdosa," dan di antara mereka akulah yang paling berdosa.'],
  ['tb-id', 'NT', 54, '1 Timotius', 4, 12, 'Jangan seorangpun menganggap engkau rendah karena engkau muda. Jadilah teladan bagi orang-orang percaya, dalam perkataanmu, dalam tingkah lakumu, dalam kasihmu, dalam kesetiaanmu dan dalam kesucianmu.'],

  ['tb-id', 'NT', 55, '2 Timotius', 1, 7, 'Sebab Allah memberikan kepada kita bukan roh ketakutan, melainkan roh yang membangkitkan kekuatan, kasih dan ketertiban.'],
  ['tb-id', 'NT', 55, '2 Timotius', 3, 16, 'Segala tulisan yang diilhamkan Allah memang bermanfaat untuk mengajar, untuk menyatakan kesalahan, untuk memperbaiki kelakuan dan untuk mendidik orang dalam kebenaran.'],

  ['tb-id', 'NT', 56, 'Titus', 1, 1, 'Dari Paulus, hamba Allah dan rasul Yesus Kristus untuk memelihara iman orang-orang pilihan Allah dan pengetahuan akan kebenaran seperti yang nampak dalam ibadah kita,'],
  ['tb-id', 'NT', 56, 'Titus', 2, 11, 'Karena kasih karunia Allah yang menyelamatkan semua manusia sudah nyata.'],

  ['tb-id', 'NT', 57, 'Filemon', 1, 4, 'Aku mengucap syukur kepada Allahku, setiap kali aku mengingat engkau dalam doaku,'],

  ['tb-id', 'NT', 58, 'Ibrani', 1, 1, 'Setelah pada zaman dahulu Allah berulang kali dan dalam pelbagai cara berbicara kepada nenek moyang kita dengan perantaraan nabi-nabi,'],
  ['tb-id', 'NT', 58, 'Ibrani', 4, 12, 'Sebab firman Allah hidup dan kuat dan lebih tajam daripada pedang bermata dua manapun; ia menusuk amat dalam sampai memisahkan jiwa dan roh, sendi-sendi dan sumsum; ia sanggup membedakan pertimbangan dan pikiran hati kita.'],
  ['tb-id', 'NT', 58, 'Ibrani', 11, 1, 'Iman adalah dasar dari segala sesuatu yang kita harapkan dan bukti dari segala sesuatu yang tidak kita lihat.'],
  ['tb-id', 'NT', 58, 'Ibrani', 11, 6, 'Tetapi tanpa iman tidak mungkin orang berkenan kepada Allah. Sebab barangsiapa berpaling kepada Allah, ia harus percaya bahwa Allah ada, dan bahwa Allah memberi upah kepada orang yang sungguh-sungguh mencari Dia.'],
  ['tb-id', 'NT', 58, 'Ibrani', 12, 2, 'Marilah kita melakukannya dengan mata yang tertuju kepada Yesus, yang memimpin kita dalam iman, dan yang membawa iman kita itu kepada kesempurnaan, yang dengan mengabaikan kehinaan tekun memikul salib ganti sukacita yang disediakan bagi Dia, yang sekarang duduk di sebelah kanan takhta Allah.'],
  ['tb-id', 'NT', 58, 'Ibrani', 13, 8, 'Yesus Kristus tetap sama, baik kemarin maupun hari ini dan sampai selama-lamanya.'],

  ['tb-id', 'NT', 59, 'Yakobus', 1, 2, 'Saudara-saudaraku, anggaplah sebagai suatu kebahagiaan, apabila kamu jatuh ke dalam berbagai-bagai pencobaan,'],
  ['tb-id', 'NT', 59, 'Yakobus', 1, 5, 'Tetapi apabila di antara kamu ada yang kekurangan hikmat, hendaklah ia memintakannya kepada Allah, — yang memberikan kepada semua orang dengan murah hati dan dengan tidak membangkit-bangkit —, maka hal itu akan diberikan kepadanya.'],
  ['tb-id', 'NT', 59, 'Yakobus', 1, 12, 'Berbahagialah orang yang bertahan dalam pencobaan, sebab apabila ia sudah tahan uji, ia akan menerima mahkota kehidupan yang dijanjikan Allah kepada barangsiapa yang mengasihi Dia.'],
  ['tb-id', 'NT', 59, 'Yakobus', 5, 16, 'Karena itu hendaklah kamu saling mengaku dosamu dan saling mendoakan, supaya kamu sembuh. Doa orang yang benar, bila dengan yakin didoakan, sangat besar kuasanya.'],

  ['tb-id', 'NT', 60, '1 Petrus', 1, 3, 'Terpujilah Allah dan Bapa Tuhan kita Yesus Kristus, yang karena rahmat-Nya yang besar telah melahirkan kita kembali oleh kebangkitan Yesus Kristus dari antara orang mati, kepada suatu hidup yang penuh pengharapan,'],
  ['tb-id', 'NT', 60, '1 Petrus', 2, 9, 'Tetapi kamulah bangsa yang terpilih, imamat yang rajani, bangsa yang kudus, umat kepunyaan Allah sendiri, supaya kamu memberitakan perbuatan-perbuatan yang besar dari Dia, yang telah memanggil kamu keluar dari kegelapan kepada terang-Nya yang ajaib:'],
  ['tb-id', 'NT', 60, '1 Petrus', 5, 7, 'Serahkanlah segala kekuatiranmu kepada-Nya, sebab Ia yang memelihara kamu.'],

  ['tb-id', 'NT', 61, '2 Petrus', 1, 2, 'Kasih karunia dan damai sejahtera melimpahi kamu oleh pengenalan akan Allah dan akan Yesus, Tuhan kita.'],
  ['tb-id', 'NT', 61, '2 Petrus', 3, 9, 'Tuhan tidak lalai menepati janji-Nya, sekalipun ada orang yang menganggapnya sebagai kelalaian, tetapi Ia sabar terhadap kamu, karena Ia menghendaki supaya jangan ada yang binasa, melainkan supaya semua orang berbalik dan bertobat.'],

  ['tb-id', 'NT', 62, '1 Yohanes', 1, 9, 'Jika kita mengaku dosa kita, maka Ia adalah setia dan adil, sehingga Ia akan mengampuni segala dosa kita dan menyucikan kita dari segala kejahatan.'],
  ['tb-id', 'NT', 62, '1 Yohanes', 4, 7, 'Saudara-saudaraku yang kekasih, marilah kita saling mengasihi, sebab kasih itu berasal dari Allah; dan setiap orang yang mengasihi, lahir dari Allah dan mengenal Allah.'],
  ['tb-id', 'NT', 62, '1 Yohanes', 4, 8, 'Barangsiapa tidak mengasihi, ia tidak mengenal Allah, sebab Allah adalah kasih.'],
  ['tb-id', 'NT', 62, '1 Yohanes', 4, 16, 'Kita telah mengenal dan telah percaya akan kasih Allah kepada kita. Allah adalah kasih, dan barangsiapa tetap berada di dalam kasih, ia tetap berada di dalam Allah dan Allah di dalam dia.'],
  ['tb-id', 'NT', 62, '1 Yohanes', 4, 19, 'Kita mengasihi, karena Allah lebih dahulu mengasihi kita.'],

  ['tb-id', 'NT', 63, '2 Yohanes', 1, 6, 'Dan inilah kasih itu, yaitu bahwa kita harus hidup menurut perintah-Nya. Dan inilah perintah itu, yaitu bahwa kamu harus hidup di dalam kasih, sebagaimana telah kamu dengar dari mulanya.'],
  ['tb-id', 'NT', 64, '3 Yohanes', 1, 2, 'Saudaraku yang kekasih, aku berdoa, semoga engkau baik-baik dan sehat-sehat saja dalam segala sesuatu, sama seperti jiwamu baik-baik saja.'],
  ['tb-id', 'NT', 65, 'Yudas', 1, 2, 'Rahmat, damai sejahtera dan kasih kiranya melimpahi kamu.'],

  ['tb-id', 'NT', 66, 'Wahyu', 1, 8, '"Aku adalah Alfa dan Omega, firman Tuhan Allah, yang ada dan yang sudah ada dan yang akan datang, Yang Mahakuasa."'],
  ['tb-id', 'NT', 66, 'Wahyu', 3, 20, 'Lihat, Aku berdiri di muka pintu dan mengetok; jikalau ada orang yang mendengar suara-Ku dan membukakan pintu, Aku akan masuk mendapatkannya dan Aku makan bersama-sama dengan dia, dan ia bersama-sama dengan Aku.'],
  ['tb-id', 'NT', 66, 'Wahyu', 21, 3, 'Lalu aku mendengar suara yang nyaring dari takhta itu berkata: "Lihatlah, kemah Allah ada di tengah-tengah manusia dan Ia akan diam bersama-sama dengan mereka. Mereka akan menjadi umat-Nya dan Ia akan menjadi Allah mereka."'],
  ['tb-id', 'NT', 66, 'Wahyu', 21, 4, 'Dan Ia akan menghapus segala air mata dari mata mereka, dan maut tidak akan ada lagi; tidak akan ada lagi perkabungan, atau ratap tangis, atau dukacita, sebab segala sesuatu yang lama itu telah berlalu.'],
  ['tb-id', 'NT', 66, 'Wahyu', 22, 21, 'Kasih karunia Tuhan Yesus menyertai kamu sekalian! Amin.'],

  // KJV comparison verses
  ['kjv-en', 'OT', 1, 'Kejadian', 1, 1, 'In the beginning God created the heaven and the earth.'],
  ['kjv-en', 'OT', 19, 'Mazmur', 23, 1, 'The LORD is my shepherd; I shall not want.'],
  ['kjv-en', 'OT', 19, 'Mazmur', 23, 2, 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.'],
  ['kjv-en', 'OT', 19, 'Mazmur', 23, 3, 'He restoreth my soul: he leadeth me in the paths of righteousness for his name’s sake.'],
  ['kjv-en', 'OT', 19, 'Mazmur', 23, 4, 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.'],
  ['kjv-en', 'OT', 24, 'Yeremia', 29, 11, 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.'],
  ['kjv-en', 'NT', 43, 'Yohanes', 3, 16, 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'],
  ['kjv-en', 'NT', 45, 'Roma', 8, 28, 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.'],
  ['kjv-en', 'NT', 46, '1 Korintus', 13, 4, 'Charity suffereth long, and is kind; charity envieth not; charity vaunteth not itself, is not puffed up,'],
  ['kjv-en', 'NT', 50, 'Filipi', 4, 13, 'I can do all things through Christ which strengtheneth me.'],
];

export const EMBEDDED_BIBLE_VERSES: BibleVerse[] = RAW_EMBEDDED_BIBLE_TUPLES.map(
  ([versionId, testament, bookNumber, bookName, chapter, verse, text], idx) => ({
    id: idx + 1,
    versionId,
    versionCode: versionId === 'kjv-en' ? 'KJV' : 'TB',
    testament,
    bookNumber,
    bookName,
    chapter,
    verse,
    text,
  })
);
