const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");

const run = promisify(execFile);
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const intervalMs = Number(process.env.PROCESSOR_INTERVAL_MS || "15000");

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
}

const headers = {
  apikey: serviceRoleKey,
  authorization: `Bearer ${serviceRoleKey}`,
  "content-type": "application/json"
};

async function rest(pathname, options = {}) {
  const response = await fetch(`${supabaseUrl}/rest/v1/${pathname}`, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) }
  });
  if (!response.ok) {
    throw new Error(`Supabase REST ${response.status}: ${await response.text()}`);
  }
  if (response.status === 204) return null;
  return response.json();
}

async function download(url, destination) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(destination, buffer);
}

async function upload(bucket, objectPath, filePath, contentType) {
  const buffer = fs.readFileSync(filePath);
  const response = await fetch(
    `${supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`,
    {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        authorization: `Bearer ${serviceRoleKey}`,
        "content-type": contentType,
        "x-upsert": "false"
      },
      body: buffer
    }
  );
  if (!response.ok) throw new Error(`Upload failed: ${response.status} ${await response.text()}`);
  return `${supabaseUrl}/storage/v1/object/public/${bucket}/${objectPath}`;
}

async function processJob(job) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "bb-go-video-"));
  const input = path.join(tempDir, "input.mp4");
  const watermark = path.join(tempDir, "watermark.png");
  const output = path.join(tempDir, "output.mp4");

  await rest(`video_processing_jobs?id=eq.${job.id}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "processing", updated_at: new Date().toISOString() })
  });

  try {
    const setting = await rest("app_settings?key=eq.watermark_asset_url&select=value");
    const watermarkUrl = setting?.[0]?.value?.url;
    if (!watermarkUrl) throw new Error("Official watermark asset URL is not configured");

    await download(job.original_url, input);
    await download(watermarkUrl, watermark);

    try {
      await run("clamscan", ["--no-summary", "--infected", input]);
    } catch (scanError) {
      const details = scanError && typeof scanError === "object" ? scanError : {};
      if (details.code === 1) throw new Error("Uploaded file failed malware scan");
      throw new Error("Malware scanner unavailable");
    }

    const sha256 = crypto.createHash("sha256").update(fs.readFileSync(input)).digest("hex");
    const probe = await run("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration,size:stream=codec_type,width,height",
      "-of", "json",
      input
    ]);
    const mediaInfo = JSON.parse(probe.stdout);
    const duration = Number(mediaInfo.format?.duration || 0);
    const videoStream = (mediaInfo.streams || []).find((stream) => stream.codec_type === "video");
    if (!duration || duration > 600) throw new Error("Video must be valid and no longer than 10 minutes");
    if (!videoStream) throw new Error("No video stream found");

    await rest(`media_assets?object_path=eq.${encodeURIComponent(job.original_url.split("/posts/").pop())}`, {
      method: "PATCH",
      body: JSON.stringify({
        sha256,
        scan_status: "clean",
        scan_result: { duration, width: videoStream.width, height: videoStream.height }
      })
    });

    await run("ffmpeg", [
      "-y",
      "-i", input,
      "-i", watermark,
      "-filter_complex",
      "[1:v]scale=iw*0.16:ih*0.16[wm];[0:v][wm]overlay=W-w-24:H-h-24",
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "22",
      "-c:a", "aac",
      "-b:a", "128k",
      "-movflags", "+faststart",
      output
    ]);

    const objectPath = `processed/${job.post_id}/${job.id}.mp4`;
    const processedUrl = await upload("posts", objectPath, output, "video/mp4");

    await rest(`video_processing_jobs?id=eq.${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "ready",
        processed_url: processedUrl,
        updated_at: new Date().toISOString()
      })
    });

    await rest(`posts?id=eq.${job.post_id}`, {
      method: "PATCH",
      body: JSON.stringify({ media_url: processedUrl })
    });
  } catch (error) {
    await rest(`media_assets?object_path=eq.${encodeURIComponent(job.original_url.split("/posts/").pop())}`, {
      method: "PATCH",
      body: JSON.stringify({
        scan_status: "failed",
        scan_result: { error: error instanceof Error ? error.message : String(error) }
      })
    }).catch(() => undefined);
    await rest(`video_processing_jobs?id=eq.${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
        updated_at: new Date().toISOString()
      })
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function loop() {
  try {
    const jobs = await rest("video_processing_jobs?status=eq.queued&order=created_at.asc&limit=3");
    for (const job of jobs || []) await processJob(job);
  } catch (error) {
    console.error(error);
  } finally {
    setTimeout(loop, intervalMs);
  }
};

loop();
