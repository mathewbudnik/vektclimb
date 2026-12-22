// Bundled Bricolage Grotesque for the web and app builds alike (main.tsx), so first paint never waits on Google Fonts.
// index.html's three fonts.googleapis.com tags are to go in the same release; until then the web may fetch both.
// The variable file with the optical-size axis, so headings get the same display cut as on the web.
import '@fontsource-variable/bricolage-grotesque/opsz.css';
