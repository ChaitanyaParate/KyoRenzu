"""
Phase 3: Preference Encoder
Converts a free-text preference string (e.g. "dark psychological thriller")
into:
  1. A set of MAL genre names to use as a hard/soft filter
  2. An optional CLIP text embedding for visual-mood matching
"""

import re
import numpy as np
import torch

# ── Full MAL genre / theme / demographic list ────────────────────────────────
MAL_GENRES = [
    "Action", "Adventure", "Avant Garde", "Award Winning",
    "Boys Love", "Comedy", "Drama", "Fantasy", "Girls Love",
    "Gourmet", "Horror", "Mystery", "Romance", "Sci-Fi",
    "Slice of Life", "Sports", "Supernatural", "Suspense",
    # Themes
    "Adult Cast", "Anthropomorphic", "CGDCT", "Childcare",
    "Combat Sports", "Crossdressing", "Delinquents", "Detective",
    "Educational", "Erotica", "Gag Humor", "Gore", "Harem",
    "Hentai", "High Stakes Game", "Historical", "Idols",
    "Isekai", "Iyashikei", "Love Polygon", "Magical Sex Shift",
    "Mahou Shoujo", "Martial Arts", "Mecha", "Medical",
    "Military", "Music", "Mythology", "Organized Crime",
    "Otaku Culture", "Parody", "Performing Arts", "Pets",
    "Psychological", "Racing", "Reincarnation", "Reverse Harem",
    "Romantic Subtext", "School", "Showbiz", "Space",
    "Strategy Game", "Super Power", "Survival", "Team Sports",
    "Time Travel", "Vampire", "Video Game", "Visual Arts", "Workplace",
    # Demographics
    "Josei", "Kids", "Seinen", "Shoujo", "Shounen",
]

# Synonym/alias map → canonical MAL genre name
SYNONYMS: dict[str, str] = {
    "dark": "Psychological",
    "thriller": "Suspense",
    "thrilling": "Suspense",
    "tense": "Suspense",
    "suspenseful": "Suspense",
    "magic": "Supernatural",
    "magical": "Supernatural",
    "futuristic": "Sci-Fi",
    "science fiction": "Sci-Fi",
    "scifi": "Sci-Fi",
    "cyberpunk": "Sci-Fi",
    "robot": "Mecha",
    "robots": "Mecha",
    "funny": "Comedy",
    "cute": "CGDCT",
    "sad": "Drama",
    "emotional": "Drama",
    "heartwarming": "Drama",
    "fight": "Action",
    "fighting": "Action",
    "battle": "Action",
    "war": "Military",
    "detective": "Mystery",
    "crime": "Mystery",
    "murder": "Mystery",
    "police": "Mystery",
    "cop": "Mystery",
    "ghost": "Supernatural",
    "demon": "Supernatural",
    "demons": "Supernatural",
    "slice of life": "Slice of Life",
    "school life": "School",
    "high school": "School",
    "romance": "Romance",
    "love": "Romance",
    "cooking": "Gourmet",
    "food": "Gourmet",
    "time travel": "Time Travel",
    "isekai": "Isekai",
    "reincarnation": "Reincarnation",
    "fantasy": "Fantasy",
    "sport": "Sports",
    "sports": "Sports",
    "competition": "Sports",
    "compete": "Sports",
    "tournament": "Sports",
    "horror": "Horror",
    "scary": "Horror",
    "creepy": "Horror",
    "eerie": "Horror",
    "music": "Music",
    "adventure": "Adventure",
    "comedy": "Comedy",
    "mystery": "Mystery",
    "ecchi": "Ecchi",
    "fanservice": "Ecchi",
    "fan service": "Ecchi",
    "gore": "Gore",
    "gory": "Gore",
    "blood": "Gore",
    "brutal": "Gore",
    "violent": "Gore",
    "violence": "Gore",
    "military": "Military",
    "samurai": "Historical",
    "ninja": "Action",
    "space": "Space",
    "alien": "Sci-Fi",
    "cyberpunk": "Sci-Fi",
    "vampire": "Vampire",
    "zombies": "Horror",
    "zombie": "Horror",
    "mecha": "Mecha",
    "cars": "Racing",
    "racing": "Racing",
    "car": "Racing",
    "dementia": "Avant Garde",
    "surreal": "Avant Garde",
    "abstract": "Avant Garde",
    "shoujo ai": "Girls Love",
    "shounen ai": "Boys Love",
    "yuri": "Girls Love",
    "yaoi": "Boys Love",
    "psychological": "Psychological",
    "mind game": "Psychological",
    "mind games": "Psychological",
    "manipulation": "Psychological",
    "mindfuck": "Psychological",
    "cult": "Psychological",
    "strategy": "High Stakes Game",
    "strategic": "High Stakes Game",
    "game of wits": "High Stakes Game",
    "survival": "Survival",
    "game": "High Stakes Game",
    "power": "Super Power",
    "superpower": "Super Power",
    "super power": "Super Power",
}

# ── Era / decade keyword → target year ──────────────────────────────────────
# Preference text keywords that signal a desired release era.
# These are resolved to a specific year which becomes the center of a Gaussian
# era-proximity score in the recommender.
import datetime as _dt
_CURRENT_YEAR = _dt.datetime.now().year

ERA_KEYWORDS: dict[str, int] = {
    # Old / classic
    "classic":      1995,
    "classics":     1995,
    "old school":   1995,
    "old-school":   1995,
    "oldschool":    1995,
    "retro":        1990,
    "vintage":      1988,
    "80s":          1985,
    "90s":          1995,
    "early 2000s":  2003,
    "2000s":        2005,
    "2010s":        2013,
    # New / recent
    "new":          _CURRENT_YEAR,
    "newest":       _CURRENT_YEAR,
    "recent":       _CURRENT_YEAR,
    "modern":       _CURRENT_YEAR,
    "latest":       _CURRENT_YEAR,
    "seasonal":     _CURRENT_YEAR,
    "current":      _CURRENT_YEAR,
    "airing":       _CURRENT_YEAR,
    "ongoing":      _CURRENT_YEAR,
}

# Build a lowercase lookup: phrase → canonical genre
_GENRE_LOWER = {g.lower(): g for g in MAL_GENRES}


def extract_genres(preference_text: str) -> set[str]:
    """
    Extract MAL genre names from free-text preference.
    Checks exact genre names + alias synonyms.
    Returns a set of canonical MAL genre strings.
    """
    text = preference_text.lower()
    found = set()

    # 1. Exact match against MAL genres (multi-word first, then single word)
    for genre_lower, genre_canonical in _GENRE_LOWER.items():
        pattern = r'\b' + re.escape(genre_lower) + r'\b'
        if re.search(pattern, text):
            found.add(genre_canonical)

    # 2. Synonym expansion
    for alias, canonical in SYNONYMS.items():
        pattern = r'\b' + re.escape(alias) + r'\b'
        if re.search(pattern, text):
            found.add(canonical)

    return found


def extract_era_year(preference_text: str) -> int | None:
    """
    Detect an era preference from free text and return a target year (int) or None.

    Examples:
        "classic dark psychological"  → 1995
        "new isekai romance"          → <current year>
        "80s retro mecha"             → 1985
        "dark psychological thriller" → None  (no era keyword)
    """
    text = preference_text.lower()
    # Longest-match first (multi-word phrases before single words)
    for phrase in sorted(ERA_KEYWORDS, key=len, reverse=True):
        pattern = r'\b' + re.escape(phrase) + r'\b'
        if re.search(pattern, text):
            return ERA_KEYWORDS[phrase]
    return None


# ── CLIP text encoder (shared with recommender.py singleton) ─────────────────
def get_safe_device() -> str:
    import recommender
    return recommender.get_safe_device()


def _get_clip():
    import recommender
    model, processor, _device = recommender._get_clip()
    return model, processor


def encode_preference_text(preference_text: str) -> np.ndarray:
    """
    Encode the preference string as a 768-d CLIP text embedding (L2-normalised).
    Used for visual-mood matching alongside the image embeddings.
    """
    import recommender
    model, processor = _get_clip()
    device = next(model.parameters()).device

    with recommender._clip_lock:
        inputs = processor(
            text=[preference_text],
            return_tensors="pt",
            padding=True,
            truncation=True,
        ).to(device)
        with torch.no_grad():
            text_out = model.text_model(
                input_ids=inputs["input_ids"],
                attention_mask=inputs["attention_mask"],
            )
            pooled = text_out.pooler_output
            text_feat = model.text_projection(pooled)
            norm = torch.clamp(text_feat.norm(dim=-1, keepdim=True), min=1e-12)
            text_feat = text_feat / norm

    return text_feat.cpu().numpy()[0]  # shape: (768,)



class EncodedPreference:
    def __init__(self, raw_text: str):
        self.raw_text = raw_text
        self.genres: set[str] = extract_genres(raw_text)
        self.era_year: int | None = extract_era_year(raw_text)
        self.text_embedding: np.ndarray = encode_preference_text(raw_text)

    def __repr__(self):
        return (
            f"EncodedPreference(genres={self.genres}, "
            f"era_year={self.era_year}, text='{self.raw_text}')"
        )


if __name__ == "__main__":
    pref = EncodedPreference("classic dark psychological thriller")
    print(f"Extracted genres: {pref.genres}")
    print(f"Era year:         {pref.era_year}")
    print(f"Text embedding shape: {pref.text_embedding.shape}")
