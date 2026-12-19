import { filmArtworkResponse } from "../server/filmArtwork.mjs";

export default {
  fetch(request) {
    return filmArtworkResponse(request);
  },
};
