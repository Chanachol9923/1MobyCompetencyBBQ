/** Our own photos of rewards, in `public/reward/<key>.webp`. */
const PICTURES = new Set(["voucher", "gold", "tshirt", "tumbler", "gift"]);

/** A picture an administrator uploaded: one of our files in Blob storage. */
export const isUploadedPicture = (image: string | null | undefined): image is string =>
  !!image && /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/rewards\//i.test(image);

/** The reward's picture: the one an administrator uploaded, else our photo for its kind, else a gift. */
export const rewardPicture = (image: string | null | undefined) =>
  image && /^https:\/\//.test(image) ? image : `/reward/${image && PICTURES.has(image) ? image : "gift"}.webp`;
