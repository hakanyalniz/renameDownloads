let twitterProfileName;
// an event listener that checks user profile names, that only works on twitter
if (
  window.location.hostname === "x.com" ||
  window.location.hostname === "twitter.com"
) {
  document.addEventListener("mousedown", (e) => {
    // find the top-level modal container
    const modal = e.target.closest('[role="dialog"]');

    if (modal) {
      // search down for the User-Name anywhere inside the modal
      const handle = extractTwitterHandle(
        modal.querySelector('[data-testid="User-Name"]'),
      );

      if (handle) {
        twitterProfileName = handle;
        return; // Exit so we don't trigger the timeline logic
      }
    }

    // if not, then fallback for Timeline clicks (standard article check)
    const timelineTweet = e.target.closest('[data-testid="tweet"]');
    if (timelineTweet) {
      const handle = extractTwitterHandle(
        timelineTweet.querySelector('[data-testid="User-Name"]'),
      );

      if (handle) {
        twitterProfileName = handle;
      }
    }
  });
}

// X renders the User-Name block with nested spans/anchors and keeps changing
// the markup, so instead of walking a fixed chain of children (children[1] ->
// firstElementChild -> span), look for the piece of text that starts with "@",
// which is the handle, e.g. "@example" -> "example"
function extractTwitterHandle(userNameContainer) {
  if (!userNameContainer) {
    return null;
  }

  const candidates = userNameContainer.querySelectorAll("span, a, div");

  // First pass: prefer leaf elements, the handle is usually a plain span
  for (const el of candidates) {
    const text = el.textContent?.trim() ?? "";
    if (
      text.startsWith("@") &&
      !text.includes(" ") &&
      el.children.length === 0
    ) {
      return text.slice(1);
    }
  }

  // Second pass: the handle can also be rendered without a leaf wrapper
  for (const el of candidates) {
    const text = el.textContent?.trim() ?? "";
    if (text.startsWith("@") && !text.includes(" ")) {
      return text.slice(1);
    }
  }

  return null;
}

// On a status/photo permalink page the author handle is part of the URL,
// e.g. /example/status/1231231234213123123/photo/1 -> "example"
function getTwitterHandleFromUrl() {
  const match = window.location.pathname.match(/^\/(@?[^/]+)\/status\/\d+/);
  return match ? match[1].replace(/^@/, "") : null;
}

// "/<handle>/status/<id>" -> "<handle>"
function handleFromTweetHref(href) {
  const match = href.match(/^\/(@?[^/]+)\/status\/\d+/);
  return match ? match[1].replace(/^@/, "") : null;
}

// Single-segment X paths that look like profile links but are not
const NON_PROFILE_PATHS = new Set(["home", "search", "explore", "notifications", "messages", "settings", "i", "compose", "hashtag", "intent", "share", "login", "signup"]);

// Extract the author handle from a tweet article. The avatar, display name
// and handle links in the header all point to "/<handle>", which is the most
// stable anchor X offers; a status permalink is the fallback.
function findAuthorInArticle(article) {
  const links = [...article.querySelectorAll('a[href^="/"]')];

  // The first bare profile link: "/<handle>"
  for (const link of links) {
    const href = link.getAttribute("href") ?? "";
    if (
      /^\/[A-Za-z0-9_]{1,15}$/.test(href) &&
      !NON_PROFILE_PATHS.has(href.slice(1))
    ) {
      return href.slice(1);
    }
  }

  // Fallback: a link to a status permalink, "/<handle>/status/<id>"
  for (const link of links) {
    const handle = handleFromTweetHref(link.getAttribute("href") ?? "");
    if (handle) {
      return handle;
    }
  }

  return null;
}

// Identify the author of the tweet that displays the image being downloaded.
// The download URL carries the media id (pbs.twimg.com/media/<id>), so the
// matching <img> can be found on the page and walked up to its tweet. This
// works on the timeline without clicking and does not depend on the
// data-testid attributes X keeps changing.
function findTweetAuthorForMedia(downloadUrl) {
  if (!downloadUrl) {
    return null;
  }

  // Media IDs can contain hyphens and underscores, e.g. "AbCd1234_-XyZ"
  const mediaMatch = downloadUrl.match(/twimg\.com\/media\/([A-Za-z0-9_-]+)/);
  if (!mediaMatch) {
    return null;
  }
  const mediaId = mediaMatch[1];

  for (const img of document.querySelectorAll("img")) {
    const sources = `${img.getAttribute("src") ?? ""} ${
      img.getAttribute("srcset") ?? ""
    }`;
    if (!sources.includes(mediaId)) {
      continue;
    }

    const article = img.closest("article");
    if (!article) {
      continue;
    }

    const author = findAuthorInArticle(article);
    if (author) {
      return author;
    }
  }

  return null;
}

function fetchGelbooruArtistName() {
  const artistName = document.querySelector(
    "#tag-list > li.tag-type-artist > a",
  );
  return artistName.innerText;
}

function fetchTwitterArtistName(downloadUrl) {
  // 1. Name captured from the tweet or modal the user clicked
  if (twitterProfileName) {
    return twitterProfileName;
  }

  // 2. Match the downloaded image against the page and read the author from
  //    its tweet card. Works on the timeline without clicking.
  const fromMedia = findTweetAuthorForMedia(downloadUrl);
  if (fromMedia) {
    return fromMedia;
  }

  // 3. The click capture above depends on X keeping the same markup. When
  //    it fails, scrape the page. Only do this on a status page, where there
  //    is a single author.
  if (/^\/@?[^/]+\/status\/\d+/.test(window.location.pathname)) {
    const userName =
      document.querySelector('article [data-testid="User-Name"]') ??
      document.querySelector('[data-testid="User-Name"]');

    const scraped = extractTwitterHandle(userName);
    if (scraped) {
      return scraped;
    }

    // 4. Last resort: the handle is always part of the URL of a status page
    const fromUrl = getTwitterHandleFromUrl();
    if (fromUrl) {
      return fromUrl;
    }
  }

  return null;
}