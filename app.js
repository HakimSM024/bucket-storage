
// ======================================
// 1. KONFIGURASI SUPABASE
// ======================================

const SUPABASE_URL = "https://fmwwbpqzlgppyedsfhsu.supabase.co";
const SUPABASE_KEY = "sb_publishable_QBDIUaQhPZCC9Njg7swzIg_fUQk52_t";

const db = supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

// ======================================
// 2. VARIABEL APLIKASI
// ======================================

let buckets = [];
let currentBucket = null;
let currentPath = "";
let currentItems = [];

const $ = (id) => document.getElementById(id);

const allowedExtensions = [
  "pdf", "docx", "xlsx", "jpg", "jpeg"
];

// ======================================
// 3. LOAD DAFTAR BUCKET
// ======================================

async function loadBuckets() {
  const { data, error } = await db.storage.listBuckets();

  if (error) {
    alert("Gagal mengambil bucket: " + error.message);
    return;
  }

  buckets = data || [];
  renderBuckets();
}

// ======================================
// 4. TAMPILKAN BUCKET
// ======================================

async function renderBuckets() {
  const container = $("bucketList");
  container.innerHTML = "";

  for (const bucket of buckets) {
    const item = document.createElement("div");
    item.className =
      "bucket-item" +
      (currentBucket === bucket.name ? " active" : "");

    item.innerHTML = `
      <span>🗂 ${escapeHTML(bucket.name)}</span>
      <span class="bucket-count">›</span>
    `;

    item.addEventListener("click", () => {
      openBucket(bucket.name);
    });

    container.appendChild(item);
  }

  if (!buckets.length) {
    container.innerHTML =
      '<p style="font-size:12px;color:#94a3b8">Belum ada bucket.</p>';
  }
}

// ======================================
// 5. MEMBUKA BUCKET
// ======================================

async function openBucket(name) {
  currentBucket = name;
  currentPath = "";

  $("currentBucket").textContent = name;
  $("bucketName").textContent = name;
  $("breadcrumb").textContent = "Cloud Storage / " + name;

  $("searchInput").value = "";

  await renderBuckets();
  await loadFiles();
}

// ======================================
// 6. MEMBUAT BUCKET
// ======================================

$("createBucket").addEventListener("click", async () => {
  const name = prompt(
    "Masukkan nama bucket (huruf kecil, angka, dan tanda -):"
  );

  if (!name) return;

  const cleanName = name.trim();

  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(cleanName)) {
    alert("Nama bucket harus 3-63 karakter, huruf kecil, angka, atau tanda -.");
    return;
  }

  const { error } = await db.storage.createBucket(
    cleanName,
    { public: false }
  );

  if (error) {
    alert("Gagal membuat bucket: " + error.message);
    return;
  }

  alert("Bucket berhasil dibuat!");
  await loadBuckets();
});

// ======================================
// 7. MEMBUAT FOLDER
// ======================================

$("createFolder").addEventListener("click", async () => {
  if (!currentBucket) {
    alert("Pilih bucket terlebih dahulu.");
    return;
  }

  const folderName = prompt("Masukkan nama folder:");

  if (!folderName) return;

  const cleanName = folderName.trim();

  if (
    cleanName.length > 80 ||
    cleanName.includes("/") ||
    cleanName === "." ||
    cleanName === ".."
  ) {
    alert("Nama folder tidak valid.");
    return;
  }

  const folderPath = currentPath
    ? `${currentPath}/${cleanName}/.keep`
    : `${cleanName}/.keep`;

  const { error } = await db.storage
    .from(currentBucket)
    .upload(folderPath, new Blob([""]), {
      upsert: false
    });

  if (error) {
    alert("Gagal membuat folder: " + error.message);
    return;
  }

  alert("Folder berhasil dibuat!");
  await loadFiles();
});

// ======================================
// 8. UPLOAD FILE
// ======================================

$("uploadButton").addEventListener("click", () => {
  if (!currentBucket) {
    alert("Pilih bucket terlebih dahulu.");
    return;
  }

  $("fileInput").click();
});

$("fileInput").addEventListener("change", async (event) => {
  await uploadFiles(event.target.files);
  event.target.value = "";
});

async function uploadFiles(files) {
  if (!currentBucket || !files.length) return;

  for (const file of Array.from(files)) {
    const extension = file.name.split(".").pop().toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      alert("Format tidak didukung: " + file.name);
      continue;
    }

    const filePath = currentPath
      ? `${currentPath}/${file.name}`
      : file.name;

    const { error } = await db.storage
      .from(currentBucket)
      .upload(filePath, file, {
        upsert: true
      });

    if (error) {
      alert("Gagal upload " + file.name + ": " + error.message);
    }
  }

  await loadFiles();
}

// ======================================
// 9. DRAG AND DROP
// ======================================

const dropZone = $("dropZone");

dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragover");
});

dropZone.addEventListener("drop", async (event) => {
  event.preventDefault();
  dropZone.classList.remove("dragover");

  if (!currentBucket) {
    alert("Pilih bucket terlebih dahulu.");
    return;
  }

  await uploadFiles(event.dataTransfer.files);
});

// ======================================
// 10. MENGAMBIL FILE DAN FOLDER
// ======================================

async function listAllFiles(bucket, path = "") {
  const { data, error } = await db.storage
    .from(bucket)
    .list(path, {
      limit: 1000,
      sortBy: { column: "name", order: "asc" }
    });

  if (error) throw error;

  let results = [];

  for (const item of data || []) {
    const fullPath = path
      ? `${path}/${item.name}`
      : item.name;

    if (item.id === null && item.metadata === null) {
      const children = await listAllFiles(bucket, fullPath);
      results.push(...children);
    } else if (item.name !== ".keep") {
      results.push({
        name: item.name,
        path: fullPath,
        metadata: item.metadata
      });
    }
  }

  return results;
}

async function loadFiles() {
  if (!currentBucket) return;

  try {
    const { data, error } = await db.storage
      .from(currentBucket)
      .list(currentPath, {
        limit: 1000,
        sortBy: { column: "name", order: "asc" }
      });

    if (error) throw error;

    currentItems = (data || [])
      .filter(item => item.name !== ".keep");

    renderFiles(currentItems);
    renderBreadcrumb();
  } catch (error) {
    alert("Gagal mengambil file: " + error.message);
  }
}

// ======================================
// 11. MENAMPILKAN FILE DAN FOLDER
// ======================================

function renderFiles(items) {
  const container = $("fileList");
  container.innerHTML = "";

  $("fileCount").textContent =
    items.filter(item => item.id !== null).length;

  $("resultInfo").textContent =
    items.length + " item ditemukan";

  if (!items.length) {
    container.innerHTML = `
      <div class="empty">
        <div class="empty-icon">📁</div>
        <h3>Folder masih kosong</h3>
        <p>Upload file atau buat folder baru.</p>
      </div>
    `;
    return;
  }

  items.forEach(item => {
    const isFolder =
      item.id === null && item.metadata === null;

    const extension = item.name.split(".").pop().toLowerCase();

    const icon = isFolder ? "📁" :
      extension === "pdf" ? "📕" :
      extension === "jpg" || extension === "jpeg" ? "🖼️" :
      extension === "xlsx" ? "📊" : "📄";

    const card = document.createElement("div");
    card.className = "file-card";

    const title = document.createElement("h4");
    title.textContent = item.name;

    const iconElement = document.createElement("div");
    iconElement.className = "file-icon";
    iconElement.textContent = icon;

    const info = document.createElement("p");
    info.textContent = isFolder
      ? "Folder"
      : formatSize(item.metadata?.size || 0);

    const buttons = document.createElement("div");
    buttons.className = "file-buttons";

    if (isFolder) {
      const open = document.createElement("button");
      open.className = "open-btn";
      open.textContent = "Buka Folder";
      open.addEventListener("click", () => {
        currentPath = currentPath
          ? `${currentPath}/${item.name}`
          : item.name;
        loadFiles();
      });
      buttons.appendChild(open);
    } else {
      const download = document.createElement("button");
      download.className = "open-btn";
      download.textContent = "Unduh";

      download.addEventListener("click", () => {
        downloadFile(
          currentBucket,
          currentPath
            ? `${currentPath}/${item.name}`
            : item.name
        );
      });

      buttons.appendChild(download);

      const remove = document.createElement("button");
      remove.className = "delete-btn";
      remove.textContent = "Hapus";

      remove.addEventListener("click", async () => {
        if (!confirm("Hapus file " + item.name + "?")) return;

        const path = currentPath
          ? `${currentPath}/${item.name}`
          : item.name;

        const { error } = await db.storage
          .from(currentBucket)
          .remove([path]);

        if (error) {
          alert(error.message);
          return;
        }

        await loadFiles();
      });

      buttons.appendChild(remove);
    }

    card.append(iconElement, title, info, buttons);
    container.appendChild(card);
  });
}

// ======================================
// 12. DOWNLOAD FILE
// ======================================

async function downloadFile(bucket, path) {
  const { data, error } = await db.storage
    .from(bucket)
    .createSignedUrl(path, 60);

  if (error) {
    alert("Gagal mengunduh: " + error.message);
    return;
  }

  window.open(data.signedUrl, "_blank");
}

// ======================================
// 13. PENCARIAN FILE
// ======================================

let searchTimer;

$("searchInput").addEventListener("input", (event) => {
  clearTimeout(searchTimer);

  searchTimer = setTimeout(async () => {
    const keyword = event.target.value.trim().toLowerCase();

    if (!currentBucket) return;

    try {
      if (!keyword) {
        await loadFiles();
        return;
      }

      const allFiles = await listAllFiles(currentBucket);

      const results = allFiles
        .filter(file =>
          file.name.toLowerCase().includes(keyword)
        )
        .map(file => ({
          name: file.name,
          id: 1,
          metadata: file.metadata,
          path: file.path
        }));

      renderSearchResults(results);
    } catch (error) {
      alert("Pencarian gagal: " + error.message);
    }
  }, 350);
});

function renderSearchResults(results) {
  const container = $("fileList");
  container.innerHTML = "";

  $("resultInfo").textContent =
    results.length + " hasil pencarian";

  if (!results.length) {
    container.innerHTML = `
      <div class="empty">
        <div class="empty-icon">🔎</div>
        <h3>File tidak ditemukan</h3>
        <p>Coba gunakan kata kunci lain.</p>
      </div>
    `;
    return;
  }

  results.forEach(file => {
    const card = document.createElement("div");
    card.className = "file-card";

    const title = document.createElement("h4");
    title.textContent = file.name;

    const info = document.createElement("p");
    info.textContent = file.path;

    const button = document.createElement("button");
    button.className = "open-btn";
    button.textContent = "Unduh";

    button.addEventListener("click", () => {
      downloadFile(currentBucket, file.path);
    });

    const icon = document.createElement("div");
    icon.className = "file-icon";
    icon.textContent = "📄";

    const buttons = document.createElement("div");
    buttons.className = "file-buttons";
    buttons.appendChild(button);

    card.append(icon, title, info, buttons);
    container.appendChild(card);
  });
}

// ======================================
// 14. NAVIGASI FOLDER
// ======================================

function renderBreadcrumb() {
  const container = $("folderPath");
  container.innerHTML = "";

  const root = document.createElement("span");
  root.textContent = currentBucket;
  root.addEventListener("click", () => {
    currentPath = "";
    loadFiles();
  });

  container.appendChild(root);

  let accumulated = "";

  currentPath.split("/").filter(Boolean).forEach(part => {
    accumulated = accumulated
      ? `${accumulated}/${part}`
      : part;

    const separator = document.createTextNode(" / ");
    const link = document.createElement("span");
    link.textContent = part;

    const target = accumulated;

    link.addEventListener("click", () => {
      currentPath = target;
      loadFiles();
    });

    container.append(separator, link);
  });
}

// ======================================
// 15. HAPUS BUCKET
// ======================================

$("deleteBucket").addEventListener("click", async () => {
  if (!currentBucket) {
    alert("Pilih bucket terlebih dahulu.");
    return;
  }

  const confirmed = confirm(
    `Hapus bucket ${currentBucket} beserta seluruh isinya?`
  );

  if (!confirmed) return;

  try {
    const files = await listAllFiles(currentBucket);

    // Hapus seluruh file
    const paths = files.map(file => file.path);

    // Hapus placeholder folder
    async function collectMarkers(path = "") {
      const { data, error } = await db.storage
        .from(currentBucket)
        .list(path, { limit: 1000 });

      if (error) throw error;

      let markers = [];

      for (const item of data || []) {
        const full = path
          ? `${path}/${item.name}`
          : item.name;

        if (item.id === null && item.metadata === null) {
          markers.push(...await collectMarkers(full));
        } else if (item.name === ".keep") {
          markers.push(full);
        }
      }

      return markers;
    }

    paths.push(...await collectMarkers());

    if (paths.length) {
      const { error: removeError } = await db.storage
        .from(currentBucket)
        .remove(paths);

      if (removeError) throw removeError;
    }

    const { error } = await db.storage.deleteBucket(currentBucket);

    if (error) throw error;

    alert("Bucket berhasil dihapus.");

    currentBucket = null;
    currentPath = "";

    $("currentBucket").textContent = "Pilih Bucket";
    $("bucketName").textContent = "Belum dipilih";
    $("fileList").innerHTML = "";
    $("fileCount").textContent = "0";

    await loadBuckets();

  } catch (error) {
    alert("Gagal menghapus bucket: " + error.message);
  }
});

// ======================================
// 16. FUNGSI PENDUKUNG
// ======================================

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576)
    return (bytes / 1024).toFixed(1) + " KB";

  return (bytes / 1048576).toFixed(2) + " MB";
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// ======================================
// 17. JALANKAN APLIKASI
// ======================================

loadBuckets();
