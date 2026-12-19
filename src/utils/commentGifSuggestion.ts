const reactions = [
  { words: /\b(ua|la sao|sao vay|gi vay|gi the|khong hieu|k hieu|hoang mang|ngo ngac|confused|wtf)\b/, label: "Ngơ ngác", query: "confused what reaction" },
  { words: /\b(khong dong y|khong on|khong ok|khong oke|khong hay|nope|that vong)\b/, label: "Không đồng ý", query: "nope shaking head" },
  { words: /\b(cam on|thanks|thank you|thankyou|tks)\b/, label: "Cảm ơn", query: "thank you gratitude" },
  { words: /\b(cuon qua|hay qua|dinh qua|xuat sac|tuyet voi|me qua|vo tay|qua da)\b/, label: "Vỗ tay", query: "applause" },
  { words: /\b(cuoi|(?:ha){2,}h?|(?:he){2,}|vui qua|hai huoc|lol|lmao)\b/, label: "Cười", query: "laughing reaction" },
  { words: /\b(buon|khoc|cam dong|roi nuoc mat)\b/, label: "Xúc động", query: "crying reaction" },
  { words: /\b(bat ngo|soc qua|wow|troi oi|khong the tin)\b/, label: "Bất ngờ", query: "surprised reaction" },
  { words: /\b(so qua|so ghe|kinh di|giat minh|run qua)\b/, label: "Giật mình", query: "scared reaction" },
  { words: /\b(yeu qua|de thuong|cute|thich qua)\b/, label: "Thả tim", query: "heart reaction" },
  { words: /\b(xin chao|chao ban|hello|hi there|hey there)\b/, label: "Chào", query: "hello waving hand" },
  { words: /\b(ok(?:e|ay|ie)?|o ke|duoc roi|duoc luon|dong y|chot|nhat tri|hop ly)\b/, label: "Đồng ý", query: "thumbs up approval" },
];

export function suggestCommentGif(draft: string) {
  const text = draft.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ");
  // Only a built-in tag can become an external search query, never the draft.
  return reactions.find(({ words }) => words.test(text)) ?? null;
}
