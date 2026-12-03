/* =====================================================
   SETTINGS
   ===================================================== */

// Solar System OpenData token.
// Generate one at https://api.le-systeme-solaire.net/generatekey.html
var PLANET_TOKEN = "dd8ac54e-0d69-4a89-b33c-a090395233b0";


/* =====================================================
   SHARED HELPERS
   ===================================================== */

// Get an element by its id.
function getElement(id) {
  return document.getElementById(id);
}

// Put text inside an element (only if the element exists).
function setText(id, value) {
  var element = getElement(id);

  if (element) {
    element.textContent = value;
  }
}

// Format a number, or return "N/A" if the value is missing.
function formatNumber(value, digits) {
  if (value === undefined || value === null || value === "") {
    return "N/A";
  }

  var number = Number(value);

  if (!Number.isFinite(number)) {
    return "N/A";
  }

  return number.toLocaleString("en-US", { maximumFractionDigits: digits });
}

// Make text safe to put inside HTML (names can contain quotes like "TH-4").
function escapeHtml(value) {
  if (value === undefined || value === null) {
    return "";
  }

  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Convert an HTML string to plain text (NASA sends links and tags inside the text).
// DOMParser is safe: it does not run scripts or load images.
function htmlToText(html) {
  if (!html) {
    return "";
  }

  var doc = new DOMParser().parseFromString(html, "text/html");

  return (doc.body.textContent || "").trim();
}


/* =====================================================
   NAVIGATION (sidebar links)
   ===================================================== */

var links = document.querySelectorAll(".nav-link[data-section]");
var sections = document.querySelectorAll(".app-section");

// Show ONE section and hide the others.
function showSection(name) {
  // Loop on all sections.
  for (var i = 0; i < sections.length; i++) {
    if (sections[i].dataset.section === name) {
      sections[i].classList.remove("hidden");
    } else {
      sections[i].classList.add("hidden");
    }
  }

  // Loop on all links to highlight the active one.
  for (var j = 0; j < links.length; j++) {
    if (links[j].dataset.section === name) {
      links[j].classList.add("bg-blue-500/10", "text-blue-400");
      links[j].classList.remove("text-slate-300", "hover:bg-slate-800");
    } else {
      links[j].classList.remove("bg-blue-500/10", "text-blue-400");
      links[j].classList.add("text-slate-300", "hover:bg-slate-800");
    }
  }

  // Close the sidebar on mobile and go to the top of the page.
  var sidebar = getElement("sidebar");

  if (sidebar) {
    sidebar.classList.remove("sidebar-open");
  }

  window.scrollTo(0, 0);
}

// Add a click event to every sidebar link.
for (var k = 0; k < links.length; k++) {
  // let keeps each link in its own loop round.
  let currentLink = links[k];

  currentLink.addEventListener("click", function (e) {
    e.preventDefault();
    showSection(currentLink.dataset.section);
  });
}

// Open and close the sidebar on mobile.
var sidebarToggle = getElement("sidebar-toggle");

if (sidebarToggle) {
  sidebarToggle.addEventListener("click", function () {
    var sidebar = getElement("sidebar");

    if (sidebar) {
      sidebar.classList.toggle("sidebar-open");
    }
  });
}


/* =====================================================
   1) TODAY IN SPACE (NASA APOD API)
   ===================================================== */

// NASA's new APOD endpoint needs no API key.
//   latest picture : https://science.nasa.gov/wp-json/wp/v2/apod-basic?per_page=1
//   one date       : https://science.nasa.gov/wp-json/wp/v2/apod-basic/YYMMDD

// This function ONLY gets the data from the API.
async function getApod(date) {
  // Write the endpoint directly.
  var url = "https://science.nasa.gov/wp-json/wp/v2/apod-basic";

  if (date) {
    // Convert YYYY-MM-DD to YYMMDD. Example: 2026-12-02 becomes 261202.
    var parts = date.split("-");

    if (parts.length !== 3) {
      throw new Error("Invalid date. Please choose a valid date.");
    }

    url += "/" + parts[0].slice(2) + parts[1] + parts[2];
  } else {
    // No date: ask for only the latest picture.
    url += "?per_page=1";
  }

  var response;

  try {
    response = await fetch(url);
  } catch (error) {
    throw new Error("Could not connect to NASA. Check your internet connection.");
  }

  if (response.status === 404) {
    throw new Error("No picture was found for this date yet. Try an earlier date.");
  }

  if (!response.ok) {
    throw new Error("NASA API error (status " + response.status + ").");
  }

  var data = await response.json();

  // The list endpoint returns an array, the date endpoint returns one object.
  if (Array.isArray(data)) {
    data = data[0];
  }

  if (!data || !data.title) {
    throw new Error("NASA returned an empty response.");
  }

  return data;
}

// The explanation comes as HTML with links. Return clean plain text.
function cleanExplanation(html) {
  var text = htmlToText(html);

  // Remove the word "Explanation:" at the start.
  text = text.replace(/^Explanation:\s*/i, "");

  // Remove the "Tomorrow's picture: ..." sentence at the end.
  var cut = text.search(/Tomorrow['’]s picture:/i);

  if (cut > 0) {
    text = text.slice(0, cut).trim();
  }

  return text;
}

// Build a video or iframe from NASA's basic_html (used when the APOD is a video).
function buildEmbed(basicHtml, title) {
  if (!basicHtml) {
    return null;
  }

  var doc = new DOMParser().parseFromString(basicHtml, "text/html");

  // Case 1: the page contains an iframe (for example a YouTube video).
  var iframe = doc.querySelector("iframe");

  if (iframe && /^(https?:)?\/\//.test(iframe.getAttribute("src") || "")) {
    var frame = document.createElement("iframe");

    frame.id = "apod-video";
    frame.className = "w-full h-full";
    frame.src = iframe.getAttribute("src");
    frame.title = title || "NASA APOD video";
    frame.allowFullscreen = true;

    return frame;
  }

  // Case 2: the page contains a normal video file.
  var source = doc.querySelector("video source");

  if (source && /^(https?:)?\/\//.test(source.getAttribute("src") || "")) {
    var video = document.createElement("video");

    video.id = "apod-video";
    video.className = "w-full h-full object-contain bg-black";
    video.src = source.getAttribute("src");
    video.controls = true;

    return video;
  }

  return null;
}

// Show the picture and keep the loading spinner until the image really finished.
function showApodImage(image, loading, src, title) {
  // Runs when the image finished downloading.
  image.onload = function () {
    loading.classList.add("hidden");
    image.classList.remove("hidden");
  };

  // Runs if the image could NOT be downloaded.
  image.onerror = function () {
    loading.classList.add("hidden");
    image.classList.add("hidden");
    setText("apod-title", title + " (image could not be loaded)");
  };

  image.alt = title;
  image.src = src; // set the src AFTER the events above
}

// Write the long date on the label next to the date input.
function updateDateLabel(dateText) {
  var label = document.querySelector('label[for="apod-date-input"] span');

  if (label && dateText) {
    label.textContent = new Date(dateText + "T00:00:00").toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }
}

// Get the data and show it on the page.
async function displayApod(date) {
  var image = getElement("apod-image");
  var loading = getElement("apod-loading");
  var container = getElement("apod-image-container");

  if (!image || !loading || !container) {
    console.error("NASA APOD: check apod-image, apod-loading and apod-image-container in the HTML.");
    return;
  }

  // Show the loading, hide the old image.
  loading.classList.remove("hidden");
  image.classList.add("hidden");

  // Remove the old video if there is one.
  var oldVideo = getElement("apod-video");

  if (oldVideo) {
    oldVideo.remove();
  }

  try {
    var data = await getApod(date);

    // Show an image, or a video.
    if (data.media_type === "image") {
      if (!data.hdurl) {
        throw new Error("NASA did not provide an image for this date.");
      }

      showApodImage(image, loading, data.hdurl, data.title);
    } else {
      var embed = buildEmbed(data.basic_html, data.title);

      if (embed) {
        container.appendChild(embed);
        loading.classList.add("hidden");
      } else if (data.hdurl) {
        // No video found, show the preview picture instead.
        showApodImage(image, loading, data.hdurl, data.title);
      } else {
        throw new Error("NASA did not provide the video for this date.");
      }
    }

    // Long date, example: December 2, 2026.
    var longDate = new Date(data.date + "T00:00:00").toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric"
    });

    // Fill the text. NASA sends HTML inside these fields, so we convert it to text.
    var credit = htmlToText(data.copyright || data.credit);

    setText("apod-date", "Astronomy Picture of the Day - " + longDate);
    setText("apod-title", data.title);
    setText("apod-explanation", cleanExplanation(data.explanation) || "No explanation available.");
    setText("apod-copyright", credit ? "© " + credit : "© NASA");
    setText("apod-date-info", data.date);
    setText("apod-media-type", data.media_type === "video" ? "Video" : "Image");

    // This span has a calendar icon inside, so we keep the icon.
    var dateDetail = getElement("apod-date-detail");

    if (dateDetail) {
      dateDetail.innerHTML = '<i class="far fa-calendar mr-2"></i>' + escapeHtml(data.date);
    }

    // Keep the date input and its label in sync with the picture shown.
    var dateField = getElement("apod-date-input");

    if (dateField) {
      dateField.value = data.date;
    }

    updateDateLabel(data.date);
  } catch (error) {
    // Something went wrong: show the message.
    loading.classList.add("hidden");
    image.classList.add("hidden");

    setText("apod-title", "Error");
    setText("apod-explanation", error.message);

    console.error("NASA APOD Error:", error);
  }
}

// Today's local date as YYYY-MM-DD.
function getTodayDate() {
  var now = new Date();

  var year = now.getFullYear();
  var month = String(now.getMonth() + 1).padStart(2, "0");
  var day = String(now.getDate()).padStart(2, "0");

  return year + "-" + month + "-" + day;
}

var today = getTodayDate();
var dateInput = getElement("apod-date-input");

if (dateInput) {
  dateInput.max = today; // no future dates
  dateInput.value = today;
  updateDateLabel(today);

  // When the user picks a date, update the label next to it.
  dateInput.addEventListener("change", function () {
    updateDateLabel(dateInput.value);
  });
}

// Button: load the date the user chose.
var loadDateButton = getElement("load-date-btn");

if (loadDateButton) {
  loadDateButton.addEventListener("click", function () {
    if (dateInput && dateInput.value) {
      displayApod(dateInput.value);
    }
  });
}

// Button: go back to the latest picture.
var todayApodButton = getElement("today-apod-btn");

if (todayApodButton) {
  todayApodButton.addEventListener("click", function () {
    displayApod();
  });
}


/* =====================================================
   2) LAUNCHES (SpaceDevs Launch Library API)
   ===================================================== */

// This function ONLY gets the data from the API.
async function getLaunches() {
  // Write the endpoint directly.
  var response;

  try {
    response = await fetch("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=10");
  } catch (error) {
    throw new Error("Could not connect to the Launch API. Check your internet connection.");
  }

  if (response.status === 429) {
    throw new Error("Too many requests (429). Try again in a few minutes.");
  }

  if (!response.ok) {
    throw new Error("Could not load launches (status " + response.status + ").");
  }

  var data = await response.json();

  // The launches list is inside the "results" property.
  return data.results || [];
}

// Launch date, example: Dec 4, 2026.
function formatDate(launch) {
  if (!launch.net) {
    return "TBD";
  }

  return new Date(launch.net).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

// Launch time in UTC, example: 12:55 PM UTC.
function formatTime(launch) {
  if (!launch.net) {
    return "TBD";
  }

  return (
    new Date(launch.net).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC"
    }) + " UTC"
  );
}

// Color of the status badge.
function statusColor(status) {
  if (status === "Go" || status === "Success") {
    return "bg-green-500/90";
  }

  if (status === "TBC") {
    return "bg-yellow-500/90";
  }

  if (status === "Failure") {
    return "bg-red-500/90";
  }

  return "bg-blue-500/90";
}

// One small row: icon + text.
function infoRow(icon, text) {
  return `
    <div class="flex items-center gap-2 text-sm">
      <i class="fas ${icon} text-slate-500 w-4"></i>
      <span class="text-slate-300 line-clamp-1">${escapeHtml(text)}</span>
    </div>
  `;
}

// One small box inside the featured launch.
function infoBox(icon, label, value) {
  return `
    <div class="bg-slate-900/50 rounded-xl p-4">
      <p class="text-xs text-slate-400 mb-1 flex items-center gap-2">
        <i class="fas ${icon}"></i>${label}
      </p>
      <p class="font-semibold text-sm">${escapeHtml(value)}</p>
    </div>
  `;
}

// Read the launch values and give default values when something is missing.
function readLaunch(launch) {
  var info = {};

  info.name = launch.name || "Unnamed launch";
  info.status = launch.status ? launch.status.abbrev : "TBD";
  info.provider = launch.launch_service_provider ? launch.launch_service_provider.name : "Unknown";
  info.rocket = launch.rocket && launch.rocket.configuration ? launch.rocket.configuration.name : "N/A";
  info.place = launch.pad && launch.pad.location ? launch.pad.location.name : "N/A";
  info.country = launch.pad && launch.pad.location ? launch.pad.location.country_code : "N/A";
  info.description = launch.mission && launch.mission.description ? launch.mission.description : "No description available.";
  info.image = launch.image || "";

  return info;
}

// Build the HTML of one small launch card.
function launchCard(launch) {
  var info = readLaunch(launch);

  // Use the image if found, if not use a rocket icon.
  var picture = `<i class="fas fa-rocket text-5xl text-slate-700"></i>`;

  if (info.image) {
    picture = `<img src="${escapeHtml(info.image)}" alt="${escapeHtml(info.name)}" class="w-full h-full object-cover" />`;
  }

  return `
  <div class="bg-slate-800/50 border border-slate-700 rounded-2xl overflow-hidden hover:border-blue-500/30 transition-all group cursor-pointer">
    <div class="relative h-48 bg-slate-900/50 flex items-center justify-center">
      ${picture}
      <div class="absolute top-3 right-3">
        <span class="px-3 py-1 ${statusColor(info.status)} text-white backdrop-blur-sm rounded-full text-xs font-semibold">${escapeHtml(info.status)}</span>
      </div>
    </div>
    <div class="p-5">
      <div class="mb-3">
        <h4 class="font-bold text-lg mb-2 line-clamp-2 group-hover:text-blue-400 transition-colors">${escapeHtml(info.name)}</h4>
        <p class="text-sm text-slate-400 flex items-center gap-2"><i class="fas fa-building text-xs"></i>${escapeHtml(info.provider)}</p>
      </div>
      <div class="space-y-2 mb-4">
        ${infoRow("fa-calendar", formatDate(launch))}
        ${infoRow("fa-clock", formatTime(launch))}
        ${infoRow("fa-rocket", info.rocket)}
        ${infoRow("fa-map-marker-alt", info.place)}
      </div>
    </div>
  </div>
  `;
}

// Build the HTML of the big featured launch (the first one).
function featuredLaunch(launch) {
  var info = readLaunch(launch);

  // Days until launch = (launch time - now) in milliseconds / milliseconds in one day.
  var days = "-";

  if (launch.net) {
    var difference = new Date(launch.net) - Date.now();
    days = Math.max(0, Math.ceil(difference / 86400000));
  }

  // Image or rocket icon.
  var picture = `
    <div class="flex items-center justify-center h-full min-h-[400px] bg-slate-800">
      <i class="fas fa-rocket text-9xl text-slate-700/50"></i>
    </div>
  `;

  if (info.image) {
    picture = `<img src="${escapeHtml(info.image)}" alt="${escapeHtml(info.name)}" class="w-full h-full object-cover" />`;
  }

  return `
  <div class="relative bg-slate-800/30 border border-slate-700 rounded-3xl overflow-hidden group hover:border-blue-500/50 transition-all">
    <div class="relative grid grid-cols-1 lg:grid-cols-2 gap-6 p-8">
      <div class="flex flex-col justify-between">
        <div>
          <div class="flex items-center gap-3 mb-4">
            <span class="px-4 py-1.5 bg-blue-500/20 text-blue-400 rounded-full text-sm font-semibold flex items-center gap-2"><i class="fas fa-star"></i>Featured Launch</span>
            <span class="px-4 py-1.5 bg-green-500/20 text-green-400 rounded-full text-sm font-semibold">${escapeHtml(info.status)}</span>
          </div>
          <h3 class="text-3xl font-bold mb-3 leading-tight">${escapeHtml(info.name)}</h3>
          <div class="flex flex-col xl:flex-row xl:items-center gap-4 mb-6 text-slate-400">
            <div class="flex items-center gap-2"><i class="fas fa-building"></i><span>${escapeHtml(info.provider)}</span></div>
            <div class="flex items-center gap-2"><i class="fas fa-rocket"></i><span>${escapeHtml(info.rocket)}</span></div>
          </div>
          <div class="inline-flex items-center gap-3 px-6 py-3 bg-linear-to-r from-blue-500/20 to-purple-500/20 rounded-xl mb-6">
            <i class="fas fa-clock text-2xl text-blue-400"></i>
            <div>
              <p class="text-2xl font-bold text-blue-400">${days}</p>
              <p class="text-xs text-slate-400">Days Until Launch</p>
            </div>
          </div>
          <div class="grid xl:grid-cols-2 gap-4 mb-6">
            ${infoBox("fa-calendar", "Launch Date", formatDate(launch))}
            ${infoBox("fa-clock", "Launch Time", formatTime(launch))}
            ${infoBox("fa-map-marker-alt", "Location", info.place)}
            ${infoBox("fa-globe", "Country", info.country)}
          </div>
          <p class="text-slate-300 leading-relaxed mb-6">${escapeHtml(info.description)}</p>
        </div>
      </div>
      <div class="relative">
        <div class="relative h-full min-h-[400px] rounded-2xl overflow-hidden bg-slate-900/50">
          ${picture}
        </div>
      </div>
    </div>
  </div>
  `;
}

// Get the launches and show them on the page.
async function displayLaunches() {
  var grid = getElement("launches-grid");

  try {
    var launches = await getLaunches();

    if (launches.length === 0) {
      if (grid) {
        grid.innerHTML = `<p class="text-slate-400 col-span-full">No upcoming launches found.</p>`;
      }

      return;
    }

    // Show how many launches we have.
    setText("launches-count", launches.length + " Launches");
    setText("launches-count-mobile", launches.length);

    // The first launch is the featured one.
    var featured = getElement("featured-launch");

    if (featured) {
      featured.innerHTML = featuredLaunch(launches[0]);
    }

    // The rest are small cards: start the loop from 1 (skip the first one).
    var cards = "";

    for (var i = 1; i < launches.length; i++) {
      cards += launchCard(launches[i]);
    }

    if (grid) {
      grid.innerHTML = cards;
    }
  } catch (error) {
    if (grid) {
      grid.innerHTML = `<p class="text-red-400 col-span-full">${escapeHtml(error.message)}</p>`;
    }

    console.error("Launches Error:", error);
  }
}


/* =====================================================
   3) PLANETS (Solar System OpenData API)
   ===================================================== */

// Short description for each planet (the API does not give it).
var descriptions = {
  mercury: "Mercury is the smallest planet and the closest to the Sun. It has almost no atmosphere, so its surface swings between extreme heat and cold.",
  venus: "Venus is the hottest planet. A thick carbon dioxide atmosphere traps heat, and it spins backwards compared with most planets.",
  earth: "Earth is the third planet from the Sun and the only known world with life. About 71% of its surface is covered by water.",
  mars: "Mars is a cold desert world with the tallest volcano in the solar system, Olympus Mons, and signs of ancient water.",
  jupiter: "Jupiter is the largest planet, a gas giant with a huge storm called the Great Red Spot and dozens of moons.",
  saturn: "Saturn is a gas giant famous for its bright rings made mostly of water ice. It is less dense than water.",
  uranus: "Uranus is an ice giant that rotates on its side, with an axial tilt of about 98 degrees.",
  neptune: "Neptune is the farthest planet from the Sun, an ice giant with the fastest winds in the solar system."
};

// The API uses French ids for some planets (for example "terre" for Earth).
// We try the French id first, then the English id.
var frenchIds = {
  mercury: "mercure",
  venus: "venus",
  earth: "terre",
  mars: "mars",
  jupiter: "jupiter",
  saturn: "saturne",
  uranus: "uranus",
  neptune: "neptune"
};

// Backup data (approximate NASA planetary fact sheet values).
// It is used ONLY if the Planets API can not be reached, so the page always works.
var localPlanets = {
  mercury: { englishName: "Mercury", semimajorAxis: 57900000, meanRadius: 2439.7, mass: { massValue: 3.30, massExponent: 23 }, density: 5.427, sideralOrbit: 88.0, sideralRotation: 1407.6, moonsCount: 0, gravity: 3.7, discoveredBy: "", discoveryDate: "", bodyType: "Planet", vol: { volValue: 6.08, volExponent: 10 }, perihelion: 46000000, aphelion: 69800000, eccentricity: 0.205, inclination: 7.0, axialTilt: 0.034, avgTemp: 440, escape: 4300 },
  venus: { englishName: "Venus", semimajorAxis: 108200000, meanRadius: 6051.8, mass: { massValue: 4.87, massExponent: 24 }, density: 5.243, sideralOrbit: 224.7, sideralRotation: -5832.5, moonsCount: 0, gravity: 8.9, discoveredBy: "", discoveryDate: "", bodyType: "Planet", vol: { volValue: 9.28, volExponent: 11 }, perihelion: 107500000, aphelion: 108900000, eccentricity: 0.007, inclination: 3.4, axialTilt: 177.4, avgTemp: 737, escape: 10400 },
  earth: { englishName: "Earth", semimajorAxis: 149600000, meanRadius: 6371.0, mass: { massValue: 5.97, massExponent: 24 }, density: 5.514, sideralOrbit: 365.2, sideralRotation: 23.9, moonsCount: 1, gravity: 9.8, discoveredBy: "", discoveryDate: "", bodyType: "Planet", vol: { volValue: 1.083, volExponent: 12 }, perihelion: 147100000, aphelion: 152100000, eccentricity: 0.017, inclination: 0.0, axialTilt: 23.4, avgTemp: 288, escape: 11200 },
  mars: { englishName: "Mars", semimajorAxis: 228000000, meanRadius: 3389.5, mass: { massValue: 6.42, massExponent: 23 }, density: 3.933, sideralOrbit: 687.0, sideralRotation: 24.6, moonsCount: 2, gravity: 3.7, discoveredBy: "", discoveryDate: "", bodyType: "Planet", vol: { volValue: 1.632, volExponent: 11 }, perihelion: 206700000, aphelion: 249300000, eccentricity: 0.094, inclination: 1.9, axialTilt: 25.2, avgTemp: 208, escape: 5000 },
  jupiter: { englishName: "Jupiter", semimajorAxis: 778500000, meanRadius: 69911, mass: { massValue: 1.898, massExponent: 27 }, density: 1.326, sideralOrbit: 4331, sideralRotation: 9.9, moonsCount: 79, gravity: 23.1, discoveredBy: "", discoveryDate: "", bodyType: "Planet", vol: { volValue: 1.431, volExponent: 15 }, perihelion: 740600000, aphelion: 816400000, eccentricity: 0.049, inclination: 1.3, axialTilt: 3.1, avgTemp: 163, escape: 59500 },
  saturn: { englishName: "Saturn", semimajorAxis: 1432000000, meanRadius: 58232, mass: { massValue: 5.68, massExponent: 26 }, density: 0.687, sideralOrbit: 10747, sideralRotation: 10.7, moonsCount: 82, gravity: 9.0, discoveredBy: "", discoveryDate: "", bodyType: "Planet", vol: { volValue: 8.271, volExponent: 14 }, perihelion: 1357600000, aphelion: 1506500000, eccentricity: 0.052, inclination: 2.5, axialTilt: 26.7, avgTemp: 133, escape: 35500 },
  uranus: { englishName: "Uranus", semimajorAxis: 2867000000, meanRadius: 25362, mass: { massValue: 8.68, massExponent: 25 }, density: 1.271, sideralOrbit: 30589, sideralRotation: -17.2, moonsCount: 27, gravity: 8.7, discoveredBy: "William Herschel", discoveryDate: "13/03/1781", bodyType: "Planet", vol: { volValue: 6.833, volExponent: 13 }, perihelion: 2732700000, aphelion: 3001400000, eccentricity: 0.047, inclination: 0.8, axialTilt: 97.8, avgTemp: 78, escape: 21300 },
  neptune: { englishName: "Neptune", semimajorAxis: 4515000000, meanRadius: 24622, mass: { massValue: 1.02, massExponent: 26 }, density: 1.638, sideralOrbit: 59800, sideralRotation: 16.1, moonsCount: 14, gravity: 11.0, discoveredBy: "Johann Galle, Urbain Le Verrier", discoveryDate: "23/09/1846", bodyType: "Planet", vol: { volValue: 6.254, volExponent: 13 }, perihelion: 4471100000, aphelion: 4558900000, eccentricity: 0.010, inclination: 1.8, axialTilt: 28.3, avgTemp: 73, escape: 23500 }
};

// This function ONLY gets the data of one planet.
// It tries the real API first, then the backup data.
async function getPlanet(id) {
  // The options object is empty by default (no token).
  var options = {};

  // Send the token in the headers when we have one.
  if (PLANET_TOKEN !== "") {
    options.headers = { Authorization: "Bearer " + PLANET_TOKEN };
  }

  // Ids to try: the French id first, then the English id.
  var idsToTry = [frenchIds[id] || id];

  if (idsToTry[0] !== id) {
    idsToTry.push(id);
  }

  // Try the real API.
  for (var i = 0; i < idsToTry.length; i++) {
    try {
      // Write the endpoint directly.
      var response = await fetch("https://api.le-systeme-solaire.net/rest/bodies/" + encodeURIComponent(idsToTry[i]), options);

      if (response.ok) {
        return await response.json();
      }

      console.warn("Planets API: status " + response.status + " for " + idsToTry[i]);
    } catch (error) {
      // Network or CORS error. The browser Console shows the details.
      console.warn("Planets API could not be reached:", error);
    }
  }

  // The API failed, so use the backup data if we have it.
  if (localPlanets[id]) {
    localPlanets[id].isLocal = true;
    return localPlanets[id];
  }

  throw new Error("Planet data is not available.");
}

// Get the planet and show it on the page.
async function displayPlanet(id) {
  // Highlight the chosen planet card with a blue border.
  var cards = document.querySelectorAll(".planet-card");

  for (var i = 0; i < cards.length; i++) {
    if (cards[i].dataset.planetId === id) {
      cards[i].classList.add("border-blue-500");
    } else {
      cards[i].classList.remove("border-blue-500");
    }
  }

  // Show our own description first (it does not need the API).
  setText("planet-detail-description", descriptions[id] || "No description available.");

  try {
    var planet = await getPlanet(id);

    // Count the moons (from the API array, or from the backup number).
    var moonsCount = 0;

    if (Array.isArray(planet.moons)) {
      moonsCount = planet.moons.length;
    } else if (planet.moonsCount !== undefined) {
      moonsCount = planet.moonsCount;
    }

    // Planet image and name.
    var planetImage = getElement("planet-detail-image");

    if (planetImage) {
      planetImage.src = "./assets/images/" + id + ".png";
      planetImage.alt = planet.englishName || id;
    }

    setText("planet-detail-name", planet.englishName || id);

    // If we used the backup data, tell the user.
    if (planet.isLocal) {
      setText(
        "planet-detail-description",
        (descriptions[id] || "") + " (Showing built-in approximate data because the Planets API could not be reached.)"
      );
    }

    // Main details.
    setText("planet-distance", formatNumber(planet.semimajorAxis, 0) + " km");
    setText("planet-radius", formatNumber(planet.meanRadius, 1) + " km");

    if (planet.mass) {
      setText("planet-mass", planet.mass.massValue + " × 10^" + planet.mass.massExponent + " kg");
    } else {
      setText("planet-mass", "N/A");
    }

    setText("planet-density", formatNumber(planet.density, 2) + " g/cm³");
    setText("planet-orbital-period", formatNumber(planet.sideralOrbit, 1) + " days");
    setText("planet-rotation", formatNumber(planet.sideralRotation, 2) + " hours");
    setText("planet-moons", moonsCount);
    setText("planet-gravity", formatNumber(planet.gravity, 2) + " m/s²");

    // Discoverer: if empty, the planet was known since ancient times.
    setText("planet-discoverer", planet.discoveredBy || "Known since antiquity");
    setText("planet-discovery-date", planet.discoveryDate || "N/A");
    setText("planet-body-type", planet.bodyType || "N/A");

    // Volume.
    if (planet.vol) {
      setText("planet-volume", planet.vol.volValue + " × 10^" + planet.vol.volExponent + " km³");
    } else {
      setText("planet-volume", "N/A");
    }

    // Orbit details.
    setText("planet-perihelion", formatNumber(planet.perihelion, 0) + " km");
    setText("planet-aphelion", formatNumber(planet.aphelion, 0) + " km");
    setText("planet-eccentricity", formatNumber(planet.eccentricity, 4));
    setText("planet-inclination", formatNumber(planet.inclination, 2) + "°");
    setText("planet-axial-tilt", formatNumber(planet.axialTilt, 2) + "°");

    // Temperature: the API gives Kelvin, so subtract 273.15 to get Celsius.
    if (planet.avgTemp !== undefined && planet.avgTemp !== null && planet.avgTemp !== 0) {
      setText("planet-temp", Math.round(planet.avgTemp - 273.15) + "°C");
    } else {
      setText("planet-temp", "N/A");
    }

    setText("planet-escape", formatNumber(planet.escape, 0) + " m/s");

    // Quick facts list.
    var facts = [
      "Orbits the Sun every " + formatNumber(planet.sideralOrbit, 1) + " days",
      "Surface gravity is " + formatNumber(planet.gravity, 2) + " m/s²",
      "Has " + moonsCount + " known moon(s)"
    ];

    // Build the list items with a for loop.
    var factsHtml = "";

    for (var j = 0; j < facts.length; j++) {
      factsHtml += `
        <li class="flex items-start">
          <i class="fas fa-check text-green-400 mt-1 mr-2"></i>
          <span class="text-slate-300">${facts[j]}</span>
        </li>
      `;
    }

    var factsList = getElement("planet-facts");

    if (factsList) {
      factsList.innerHTML = factsHtml;
    }
  } catch (error) {
    // Keep our own description and add the error message.
    setText(
      "planet-detail-description",
      (descriptions[id] || "Planet information") + " (Details could not be loaded: " + error.message + ")"
    );

    console.error("Planet Error:", error);
  }
}

// Add a click event to every planet card.
var planetCards = document.querySelectorAll(".planet-card");

for (var p = 0; p < planetCards.length; p++) {
  // let keeps each card in its own loop round.
  let card = planetCards[p];

  card.addEventListener("click", function () {
    displayPlanet(card.dataset.planetId);
  });
}


/* =====================================================
   START: RUN WHEN THE PAGE OPENS
   ===================================================== */

displayApod(); // the latest NASA picture
displayLaunches(); // upcoming launches
displayPlanet("earth"); // Earth is the first planet shown