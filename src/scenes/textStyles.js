// Matches the Wizz logo: pale lilac letters with a dark navy outline
export const TEXT_STYLE = {
  fontFamily: '"Jacquard 12"',
  fontSize: "72px",
  fill: "#e9d6f2",
  stroke: "#0b2540",
  strokeThickness: 8,
};

export const HOVER_STYLE = { fill: "#ffffff", stroke: "#5b2a86" };

// A copy of TEXT_STYLE with some values changed
export const textStyle = (overrides = {}) => ({ ...TEXT_STYLE, ...overrides });

// text: score and banners; sparkle: crystal sparkles and knockout bursts
export const PLAYER_COLORS = {
  p1: { name: "Purple", text: "#c79bff", sparkle: 0xc79bff },
  p2: { name: "Green", text: "#5fe39a", sparkle: 0x7fe0a6 },
};
