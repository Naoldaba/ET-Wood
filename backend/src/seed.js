// Seed the database from the catalog that used to be hard-coded in index.html,
// plus genres, a demo admin and a demo user. Works on either engine.
// Idempotent: clears content tables and re-inserts.
import bcrypt from 'bcryptjs';
import db, { initSchema } from './db.js';

// title: transliteration, title_am: Amharic, poster: file under /img,
// genres: soft categories for the demo (editable later via the admin UI).
const movies = [
  // ---- Featured ----
  { title: 'Bale Tera',        title_am: 'ባሌ ተራ',       poster: 'trending_bale_tera.jpg',        type: 'movie', featured: 1, trending: 1, genres: ['Drama'] },
  { title: 'Asir',             title_am: 'አስር',          poster: 'trending_asir.jpg',             type: 'movie', featured: 1, trending: 1, genres: ['Thriller'] },
  { title: 'Anchin Lene',      title_am: 'አንቺን ለኔ',      poster: 'trending_anchin_lene.jpg',      type: 'movie', featured: 1, trending: 1, genres: ['Romance'] },
  { title: 'Diridir',          title_am: 'ድርድር',         poster: 'trending_diridir.jpg',          type: 'movie', featured: 1, trending: 1, imdb: 4.2, genres: ['Drama'] },
  { title: 'Kiya',             title_am: 'ኪያ',           poster: 'featured_kiya.jpg',             type: 'movie', featured: 1, trending: 1, imdb: 3.9, genres: ['Drama'] },

  // ---- Trending movies ----
  { title: 'Adinas',           title_am: 'አዲናስ',        poster: 'featured_adinas.jpg',           type: 'movie', trending: 1, imdb: 2.6, genres: ['Comedy'] },
  { title: 'Arat Kilo',        title_am: 'አራት ኪሎ',      poster: 'featured_arat_kilo.jfif',       type: 'movie', trending: 1, genres: ['Historical'] },
  { title: 'Bekum Kafeqersh',  title_am: 'በቁም ካፈቀርሽኝ',  poster: 'featured_bekum_kafeqersh.jfif', type: 'movie', trending: 1, genres: ['Romance'] },
  { title: 'Hulet Metaweqia',  title_am: 'ሁለት መታወቂያ',   poster: 'featured_hulet_metaweqia.jfif', type: 'movie', trending: 1, genres: ['Comedy'] },
  { title: 'Ende Abat',        title_am: 'እንደ አባት',      poster: 'trending_ende_abat.jfif',       type: 'movie', trending: 1, genres: ['Family'] },
  { title: 'Fikir Yalebotaw',  title_am: 'ፍቅር ያለቦታው',   poster: 'trending_fikir_yalebotaw.webp', type: 'movie', trending: 1, genres: ['Romance'] },
  { title: 'Filmiya',          title_am: 'ፍልሚያ',         poster: 'trending_filmiya.jpg',          type: 'movie', trending: 1, genres: ['Action'] },
  { title: 'Hidar',            title_am: 'ህዳር',          poster: 'trending_hidar.jpg',            type: 'movie', trending: 1, genres: ['Drama'] },
  { title: 'Rub Guday',        title_am: 'ሩብ ጉዳይ',       poster: 'trending_rub_guday.jpg',        type: 'movie', trending: 1, genres: ['Thriller'] },
  { title: 'Yebalesilxan Lij', title_am: 'የባለስልጣን ልጅ',  poster: 'trending_yebalesilxan_lij.jpg', type: 'movie', trending: 1, genres: ['Drama'] },
  { title: 'Atse Mandela',     title_am: 'አዔ ማንዴላ',     poster: 'imdb_atse_mandela.jpg',         type: 'movie', trending: 1, genres: ['Comedy'] },
  { title: 'Difret',           title_am: 'ድፍረት',         poster: 'imdb_difret.jfif',              type: 'movie', trending: 1, imdb: 4.8, genres: ['Drama'] },
  { title: 'Dingilu',          title_am: 'ድንግሉ',         poster: 'imdb_dingilu.jpeg',             type: 'movie', trending: 1, genres: ['Drama'] },
  { title: 'Neke Balager',     title_am: 'ነቄ ባላገር',      poster: 'imdb_neke_balager.jfif',        type: 'movie', trending: 1, imdb: 3.0, genres: ['Comedy'] },
  { title: 'Salnegrat',        title_am: 'ሳልነግራት',      poster: 'imdb_salnegrat.jfif',           type: 'movie', trending: 1, genres: ['Romance'] },
  { title: 'Siryet',           title_am: 'ስርየት',         poster: 'imdb_siryet.jpeg',              type: 'movie', trending: 1, genres: ['Drama'] },
  { title: 'Tewulign',         title_am: 'ተውልኝ',         poster: 'imdb_tewulign.jfif',            type: 'movie', trending: 1, genres: ['Drama'] },
  { title: 'Yefiqir Sew',      title_am: 'የፍቅር ሰው',      poster: 'imdb_yefiqir_sew.jfif',         type: 'movie', trending: 1, imdb: 1.8, genres: ['Romance'] },
  { title: 'Xiqur Ena Nech 2', title_am: 'ጥቁር እና ነጭ 2',  poster: 'imdb_xiqur_ena_nech.jfif',      type: 'movie', trending: 1, imdb: 4.7, genres: ['Drama'] },
  { title: 'Lamba',            title_am: 'ላምባ',          poster: 'trending_lamba.jfif',           type: 'movie', trending: 1, genres: ['Comedy'] },

  // ---- TV shows ----
  { title: 'Adey',             title_am: 'አደይ',          poster: 'tvshow_adey.webp',              type: 'tv', imdb: 5.4, genres: ['Drama'] },
  { title: 'Eregnaye',         title_am: 'እረኛዬ',         poster: 'tvshow_eregnaye.webp',          type: 'tv', genres: ['Drama'] },
  { title: 'Besintu',          title_am: 'በስንቱ',         poster: 'tvshow_besintu.webp',           type: 'tv', imdb: 5.1, genres: ['Drama'] },
  { title: 'Zexenegnaw Shi',   title_am: 'ዘጠነኛው ሺህ',    poster: 'tvshow_zexenegnaw_shi.webp',    type: 'tv', genres: ['Drama'] },
  { title: 'Zemen',            title_am: 'ዘመን',          poster: 'tvshow_zemen.jfif',             type: 'tv', genres: ['Drama'] },
  { title: 'Yebeteseb Chewata',title_am: 'የቤተሰብ ጨዋታ',   poster: 'tvshow_yebeteseb_chewata.jfif', type: 'tv', genres: ['Family'] },
  { title: 'Senselet',         title_am: 'ሰንሰለት',        poster: 'tvshow_senselet.jpg',           type: 'tv', genres: ['Drama'] },
  { title: 'Yegir Esat',       title_am: 'የእግር እሳት',     poster: 'tvshow_yegir_esat.jfif',        type: 'tv', genres: ['Drama'] },
  { title: 'Sewlesew',         title_am: 'ሰውለሰው',        poster: 'tvshow_sewlesew.jfif',          type: 'tv', genres: ['Drama'] },
  { title: 'TechTalk',         title_am: 'ቴክቶክ',         poster: 'tvshow_techtalk.webp',          type: 'tv', genres: ['Documentary'] },
];

const GENERIC_SYNOPSIS = 'Synopsis coming soon.';

await initSchema();

const genreCount = await db.tx(async () => {
  // Reset content tables (order respects foreign keys).
  await db.run('DELETE FROM movie_genres');
  await db.run('DELETE FROM genres');
  await db.run('DELETE FROM movies');

  // Distinct genres first.
  const names = [...new Set(movies.flatMap((m) => m.genres || []))].sort();
  const genreId = {};
  for (const name of names) {
    genreId[name] = await db.insert('INSERT INTO genres (name) VALUES (@name)', { name });
  }

  for (const m of movies) {
    const id = await db.insert(`
      INSERT INTO movies (title, title_am, type, poster, imdb_rating, synopsis, is_featured, is_trending)
      VALUES (@title, @title_am, @type, @poster, @imdb_rating, @synopsis, @is_featured, @is_trending)
    `, {
      title: m.title, title_am: m.title_am ?? null, type: m.type ?? 'movie',
      poster: `/img/${m.poster}`, imdb_rating: m.imdb ?? null, synopsis: GENERIC_SYNOPSIS,
      is_featured: m.featured ?? 0, is_trending: m.trending ?? 0,
    });
    for (const g of m.genres || []) {
      await db.run(
        'INSERT INTO movie_genres (movie_id, genre_id) VALUES (@mid, @gid) ON CONFLICT (movie_id, genre_id) DO NOTHING',
        { mid: id, gid: genreId[g] }
      );
    }
  }
  return names.length;
});

// --- Seed the demo admin (idempotent upsert on email) ---
const adminEmail = process.env.ADMIN_EMAIL || 'admin@etwood.net';
const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
await db.run(`
  INSERT INTO users (name, email, password_hash, role)
  VALUES (@name, @email, @hash, 'admin')
  ON CONFLICT (email) DO UPDATE SET
    name = excluded.name, password_hash = excluded.password_hash, role = excluded.role
`, { name: 'ETwood Admin', email: adminEmail, hash: bcrypt.hashSync(adminPass, 10) });

console.log(`Seeded ${movies.length} titles, ${genreCount} genres.`);
console.log(`Admin account: ${adminEmail} / ${adminPass}`);
await db.close();
