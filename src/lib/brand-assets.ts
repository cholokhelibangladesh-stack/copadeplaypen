import copaLogoAsset from "@/assets/copa-logo-v2.png.asset.json";
import sponsorJtclAsset from "@/assets/sponsor-jtcl.png.asset.json";
import sponsorEuphoriaAsset from "@/assets/sponsor-euphoria-v2.png.asset.json";
import sponsorUnifiedAsset from "@/assets/sponsor-unified-v2.png.asset.json";
import sponsorMsiAsset from "@/assets/sponsor-msi-v2.png.asset.json";
import sponsorDboxAsset from "@/assets/sponsor-dbox-v2.png.asset.json";
import sponsorOrjonAsset from "@/assets/sponsor-orjon.png.asset.json";
import sponsorArchAsset from "@/assets/sponsor-arch.png.asset.json";

export const COPA_LOGO_URL = copaLogoAsset.url;

// JTCL — Title sponsor (always featured, sized larger than the rest)
export const TITLE_SPONSOR = {
  name: "JTCL — Japan Technology & Construction Ltd.",
  url: sponsorJtclAsset.url,
};

// Other sponsors (equal weight)
export const SPONSOR_LOGOS = [
  { name: "DBox Academy", url: sponsorDboxAsset.url },
  { name: "Unified Information Technology Limited", url: sponsorUnifiedAsset.url },
  { name: "MSI", url: sponsorMsiAsset.url },
  { name: "Euphoria", url: sponsorEuphoriaAsset.url },
  { name: "Orjon", url: sponsorOrjonAsset.url },
  { name: "Arch", url: sponsorArchAsset.url },
];
