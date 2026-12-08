const markdownIt = require("markdown-it")({ html: true });

module.exports = function(eleventyConfig) {
  const defaultStream = "https://ubuntu.tailb6b0dd.ts.net/live";
  const radioStreamUrl = (process.env.RADIO_STREAM_URL ?? defaultStream).trim();
  const defaultMetadataUrl = radioStreamUrl === defaultStream
    ? new URL("/status-json.xsl", defaultStream).href
    : "";
  const radioMetadataUrl = (process.env.RADIO_METADATA_URL ?? defaultMetadataUrl).trim();
  const defaultEventsUrl = radioStreamUrl === defaultStream
    ? new URL("/radio-events", defaultStream).href
    : "";
  const radioEventsUrl = (process.env.RADIO_EVENTS_URL ?? defaultEventsUrl).trim();
  for (const [name, value] of Object.entries({
    RADIO_STREAM_URL: radioStreamUrl,
    RADIO_METADATA_URL: radioMetadataUrl,
    RADIO_EVENTS_URL: radioEventsUrl
  })) {
    if (!value) continue;
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error(`${name} debe ser una URL HTTPS pública sin credenciales.`);
    }
  }
  eleventyConfig.addGlobalData("radioStreamUrl", radioStreamUrl);
  eleventyConfig.addGlobalData("radioMetadataUrl", radioMetadataUrl);
  eleventyConfig.addGlobalData("radioEventsUrl", radioStreamUrl ? radioEventsUrl : "");
  eleventyConfig.addGlobalData("radioMount", (process.env.RADIO_MOUNT ?? "/privateclub.mp3").trim());

  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/js");
  eleventyConfig.addPassthroughCopy("src/img");
  eleventyConfig.addPassthroughCopy("src/admin");

  // Collections
  eleventyConfig.addCollection("posts", function(collectionApi) {
    return collectionApi.getFilteredByGlob("src/posts/*.md").reverse();
  });

  eleventyConfig.addCollection("tagList", function(collectionApi) {
    const tagSet = new Set();
    collectionApi.getAll().forEach(item => {
      (item.data.tags || []).forEach(tag => {
        if (tag !== "posts") tagSet.add(tag);
      });
    });
    return [...tagSet].sort();
  });

  // Filters
  eleventyConfig.addFilter("dateFormat", function(date) {
    const d = new Date(date);
    const day = d.toLocaleDateString("es-ES", { day: "numeric", timeZone: "UTC" });
    const month = d.toLocaleDateString("es-ES", { month: "long", timeZone: "UTC" });
    const year = d.toLocaleDateString("es-ES", { year: "numeric", timeZone: "UTC" });
    return `${day}/${month}/${year}`;
  });

  // "post-punk" -> "Post-Punk"
  eleventyConfig.addFilter("tagLabel", function(tag) {
    return String(tag).split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join("-");
  });

  eleventyConfig.addFilter("limit", function(arr, limit) {
    return arr.slice(0, limit);
  });

  // Secciones del escritorio por formato de publicación: albumes y selecciones
  eleventyConfig.addFilter("albumes", function(posts) {
    return (posts || []).filter(p => p.data.formato === "albumes");
  });

  eleventyConfig.addFilter("selecciones", function(posts) {
    return (posts || []).filter(p => p.data.formato === "selecciones");
  });

  eleventyConfig.addFilter("markdown", function(content) {
    return markdownIt.render(content || "");
  });

  eleventyConfig.addFilter("spotifyEmbedUrl", function(url) {
    const match = String(url || "").match(/open\.spotify\.com\/(playlist|album|track|show|episode)\/([a-zA-Z0-9]+)/);
    return match ? `https://open.spotify.com/embed/${match[1]}/${match[2]}` : "";
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      layouts: "_layouts"
    }
  };
};
