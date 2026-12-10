// The cat album (DESIGN.md §4 Progression): six pages of 8 breeds. Each breed has its coat colours and a
// pattern the cat shader draws (also the colour-blind cue): 0 solid, 1 stripes, 2 patches, 3 points
// (dark face, paws and tail), 4 tuxedo (white chest and paws), 5 spots, 6 sparkle (Legends).

export interface Breed {
  id: string;
  name: string;
  /** Main coat, second coat (stripes / patches / points), belly and paws. */
  coat: string;
  mark: string;
  belly: string;
  pattern: number;
  /** Sightings needed to join the album. */
  need: number;
}

export interface AlbumPage {
  id: string;
  icon: string;
  breeds: Breed[];
}

const B = (id: string, name: string, coat: string, mark: string, belly: string, pattern: number, need = 0): Breed => ({ id, name, coat, mark, belly, pattern, need });

export const PAGES: AlbumPage[] = [
  {
    id: "house",
    icon: "🏠",
    breeds: [
      B("tabby", "Tabby", "#b08a5a", "#6a4a2a", "#e8d6b8", 1),
      B("ginger", "Ginger", "#f0954a", "#c4622a", "#ffe2c0", 1),
      B("tuxedo", "Tuxedo", "#2a2a30", "#2a2a30", "#f4f2ee", 4),
      B("calico", "Calico", "#f4efe6", "#e0883a", "#ffffff", 2),
      B("black", "Black Cat", "#26242c", "#3a3644", "#3a3644", 0),
      B("grey", "Grey", "#8c96a4", "#6a7482", "#c8ced6", 0),
      B("white", "White", "#f6f3ee", "#e2dcd2", "#ffffff", 0),
      B("tortie", "Tortoiseshell", "#3a2a24", "#d07a32", "#5a3a2a", 2),
    ],
  },
  {
    id: "shorthair",
    icon: "🐾",
    breeds: [
      B("siamese", "Siamese", "#f2e6d0", "#5a4032", "#fff6e6", 3),
      B("abyssinian", "Abyssinian", "#c47a42", "#8a4e26", "#e8b080", 1),
      B("bengal", "Bengal", "#e0a450", "#3a2616", "#f6deb0", 5),
      B("russianblue", "Russian Blue", "#7a8ca8", "#64748e", "#9aa8c0", 0),
      B("british", "British Shorthair", "#8a94a6", "#737c8e", "#b0b8c6", 0),
      B("burmese", "Burmese", "#7a5236", "#5a3a24", "#9a6e4c", 0),
      B("bombay", "Bombay", "#1c1a20", "#2c2830", "#2c2830", 0),
      B("mau", "Egyptian Mau", "#c8c0aa", "#4a463c", "#ece6d6", 5),
    ],
  },
  {
    id: "fluffy",
    icon: "☁️",
    breeds: [
      B("persian", "Persian", "#f2ece4", "#d8ccbc", "#ffffff", 0),
      B("mainecoon", "Maine Coon", "#8a6a48", "#4a3622", "#e0ccae", 1),
      B("ragdoll", "Ragdoll", "#f0e8dc", "#6a6a7a", "#ffffff", 3),
      B("norwegian", "Norwegian Forest", "#9a8a74", "#5a4c3c", "#e6dcc8", 1),
      B("birman", "Birman", "#ece0c6", "#6a5040", "#ffffff", 3),
      B("himalayan", "Himalayan", "#f4ead8", "#7a5a44", "#fffaf0", 3),
      B("angora", "Turkish Angora", "#fbfaf6", "#efe8de", "#ffffff", 0),
      B("siberian", "Siberian", "#a08a6a", "#5e4a34", "#e8dac0", 1),
    ],
  },
  {
    id: "curious",
    icon: "🎀",
    breeds: [
      B("sphynx", "Sphynx", "#f0c4b0", "#d89a88", "#f8d8cc", 2),
      B("fold", "Scottish Fold", "#a0a8b4", "#7a828e", "#d6dae0", 1),
      B("devon", "Devon Rex", "#c8a886", "#9a7a5a", "#ecdcc6", 0),
      B("cornish", "Cornish Rex", "#5a5a66", "#f2eee8", "#f2eee8", 2),
      B("manx", "Manx", "#d8a060", "#a06a34", "#f6dcb8", 1),
      B("munchkin", "Munchkin", "#e8c89a", "#c4925a", "#fff0da", 2),
      B("curl", "American Curl", "#d8d0c4", "#8a7a6a", "#f6f2ec", 1),
      B("bobtail", "Japanese Bobtail", "#ffffff", "#2a2a2a", "#ffffff", 2),
    ],
  },
  {
    id: "travellers",
    icon: "🧳",
    breeds: [
      B("van", "Turkish Van", "#fbf8f2", "#c4702e", "#ffffff", 2),
      B("singapura", "Singapura", "#d6b48c", "#8a6440", "#f0dcc0", 1),
      B("korat", "Korat", "#8a98ae", "#a8b6c8", "#a8b6c8", 0),
      B("chartreux", "Chartreux", "#6e7c92", "#5a6880", "#8a96aa", 0),
      B("somali", "Somali", "#c86a32", "#7a3a1a", "#f0b480", 1),
      B("ocicat", "Ocicat", "#e2c494", "#6a4a2a", "#f6e6c6", 5),
      B("havana", "Havana Brown", "#6a3a26", "#4a2618", "#8a5236", 0),
      B("tonkinese", "Tonkinese", "#b4946c", "#5a4030", "#d8c0a0", 3),
    ],
  },
  {
    id: "legends",
    icon: "🌟",
    breeds: [
      B("lucky", "Lucky Gold Cat", "#ffcf4a", "#e0962a", "#fff2b0", 6, 9),
      B("moon", "Moon Cat", "#dfe6ff", "#9aa6d8", "#ffffff", 6, 9),
      B("ghost", "Ghost Cat", "#eef4ff", "#c4d4f0", "#ffffff", 0, 10),
      B("starry", "Starry Cat", "#2a2a5a", "#ffe680", "#3a3a7a", 6, 10),
      B("sakura", "Sakura Cat", "#ffc4d8", "#ff8ab0", "#fff0f6", 2, 10),
      B("ember", "Ember Cat", "#e2482a", "#ffb03a", "#ffd08a", 1, 11),
      B("mint", "Mint Cat", "#9ae6c8", "#4ab490", "#e6fff4", 1, 11),
      B("rainbow", "Rainbow Cat", "#ff8ab0", "#7ac8ff", "#fff6a0", 6, 12),
    ],
  },
];

/** Every breed, page by page (breed index = page·8 + slot). */
export const BREEDS: Breed[] = PAGES.flatMap((p) => p.breeds);

/** Total stars needed to open each page. */
export const PAGE_STARS = [0, 60, 150, 250, 360, 480];

/** Sightings a breed needs: about 10 levels a page (≈5 cats a level, 8 breeds). */
export function sightingsFor(page: number, slot: number): number {
  const b = PAGES[page].breeds[slot];
  if (b.need) return b.need * 6;
  return Math.round((5 + page * 1.6) * (0.85 + slot * 0.06));
}
