export const NAV = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about/" },
  { label: "Writing", href: "/writing/" },
] as const;

export const SOCIALS = [
  { label: "Email", href: "mailto:hellothere@cristobalgrana.me" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/cristobal-grana-samanez/" },
  { label: "GitHub", href: "https://github.com/cristobalwee" },
  { label: "X", href: "https://x.com/cristo_grana" },
  {
    label: "Resume",
    href: "https://www.dropbox.com/scl/fi/52irlvrcujjtmb0nvyitj/resume-combined.pdf?rlkey=vvn946gyqxrmpwzmmpjnro9ew&st=jjvklpnk&dl=0",
  },
] as const;

/** "2026-06-08" → "June 8, 2026" (dates are calendar days, not instants). */
export const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
