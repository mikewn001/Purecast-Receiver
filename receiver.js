/**
 * PureCast Custom Receiver Logic
 * Handles: SRT -> VTT conversion, CORS bypass via Proxy, and Subtitle Injection
 */

console.log("PureCast Receiver: Logic Loaded");

const receiver = cast.framework.CastReceiver();

// Listen for media status changes to detect new subtitles sent from the app
receiver.addEventListener(cast.framework.events.EventType.MEDIA_STATUS_CHANGED, (event) => {
    const mediaStatus = event.mediaStatus;
    if (!mediaStatus || !mediaStatus.metadata) return;

    const metadata = mediaStatus.metadata;
    const subtitleUrl = metadata.getString(kGCKMetadataKeySubtitle);
    const subtitleLabel = metadata.getString("subtitleLabel");

    if (subtitleUrl) {
        console.log("PureCast: Subtitle URL detected: " + subtitleUrl);
        processSubtitle(subtitleUrl, subtitleLabel);
    }
});

async function processSubtitle(url, label) {
    try {
        // 1. Handle CORS
        // We use a public CORS proxy. For production, you should host your own.
        const proxyUrl = "https://cors-anywhere.herokuapp.com/"; 
        const finalFetchUrl = url.startsWith('data:') ? url : proxyUrl + url;

        console.log("PureCast: Fetching subtitle content...");
        const response = await fetch(finalFetchUrl);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const text = await response.text();

        // 2. Convert SRT to VTT if necessary
        let vttContent = text;
        if (!text.trim().startsWith("WEBVTT")) {
            console.log("PureCast: Converting SRT to VTT...");
            vttContent = convertSrtToVtt(text);
        }

        // 3. Create a Blob URL for the Chromecast's browser to use
        const blob = new Blob([vttContent], { type: 'text/vtt' });
        const blobUrl = URL.createObjectURL(blob);

        // 4. Inject into the video element
        // The Cast SDK manages the video element, but we can access it via the DOM
        const videoElement = document.querySelector('video');
        if (videoElement) {
            // Remove existing custom tracks to avoid duplicates
            const existingTracks = videoElement.querySelectorAll('track');
            existingTracks.forEach(track => track.remove());

            const track = document.createElement('track');
            track.kind = 'subtitles';
            track.label = label || "PureCast Subtitles";
            track.srclang = 'en';
            track.src = blobUrl;
            track.default = true;
            
            videoElement.appendChild(track);
            console.log("PureCast: Subtitle track successfully injected.");
            updateStatus("Subtitles Loaded: " + (label || "OK"));
        } else {
            console.error("PureCast: Video element not found in DOM");
        }

    } catch (error) {
        console.error("PureCast: Subtitle processing failed:", error);
        updateStatus("Subtitle Error: " + error.message);
    }
}

function convertSrtToVtt(srt) {
    // Standard SRT to VTT conversion:
    // 1. Add WEBVTT header
    // 2. Replace commas in timestamps with dots (00:00:01,000 -> 00:00:01.000)
    let vtt = "WEBVTT\n\n";
    const lines = srt.split(/\r?\n/);
    
    for (let line of lines) {
        if (line.includes(" --> ")) {
            vtt += line.replace(/,/g, '.') + "\n";
        } else {
            vtt += line + "\n";
        }
    }
    return vtt;
}

function updateStatus(msg) {
    const overlay = document.getElementById('status-overlay');
    if (overlay) {
        overlay.innerText = msg;
        setTimeout(() => {
            overlay.innerText = "PureCast Receiver Active";
        }, 5000);
    }
}