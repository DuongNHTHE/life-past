import test from "node:test";
import assert from "node:assert/strict";
import {
  validateDate,
  dateLabel,
  dateKey,
  sortMemories,
} from "../lib/memory-types";
import {
  buildMemoryForm,
  getUploadedPhotos,
  validatePhotoBatch,
  MAX_PHOTOS_PER_MEMORY,
  MAX_PHOTO_BYTES,
  MAX_PHOTO_BATCH_BYTES,
} from "../lib/photo-upload";
test("multiple photos share one optional memory date in a multipart request", async () => {
  const files = ["a.png", "b.png", "c.png"].map(
    (name) => new File([name], name, { type: "image/png" }),
  );
  const date = { day: 14, month: 2, year: 2026 };
  const body = buildMemoryForm(date, "", [], files);
  const form = await new Request("http://localhost/api/memories", {
    method: "POST",
    body,
  }).formData();
  assert.deepEqual(form.getAll("date"), [JSON.stringify(date)]);
  const received = getUploadedPhotos(form);
  assert.deepEqual(
    received.map((file) => file.name),
    files.map((file) => file.name),
  );
  assert.deepEqual(await Promise.all(received.map((file) => file.text())), [
    "a.png",
    "b.png",
    "c.png",
  ]);
  assert.doesNotThrow(() => validatePhotoBatch(received));
  assert.equal(buildMemoryForm({}, "", [], files).get("date"), "{}");
});
test("photo batch limits include retained photos and total new upload bytes", () => {
  const small = { size: 1 };
  assert.doesNotThrow(() =>
    validatePhotoBatch([small], MAX_PHOTOS_PER_MEMORY - 1),
  );
  assert.throws(() =>
    validatePhotoBatch([small, small], MAX_PHOTOS_PER_MEMORY - 1),
  );
  assert.throws(() => validatePhotoBatch([{ size: 0 }]));
  assert.throws(() => validatePhotoBatch([{ size: MAX_PHOTO_BYTES + 1 }]));
  const maxBatch = Array.from(
    { length: MAX_PHOTO_BATCH_BYTES / MAX_PHOTO_BYTES },
    () => ({ size: MAX_PHOTO_BYTES }),
  );
  assert.doesNotThrow(() => validatePhotoBatch(maxBatch));
  assert.throws(() => validatePhotoBatch([...maxBatch, small]));
});
test("all date parts optional", () => {
  assert.deepEqual(validateDate({}), {});
  assert.equal(dateLabel({}), "Chưa rõ thời gian");
  assert.deepEqual(validateDate({ year: 2025 }), { year: 2025 });
  assert.deepEqual(validateDate({ day: 29, month: 2 }), { day: 29, month: 2 });
});
test("date validity", () => {
  assert.throws(() => validateDate({ year: 2025, month: 2, day: 29 }));
  assert.deepEqual(validateDate({ year: 2024, month: 2, day: 29 }), {
    year: 2024,
    month: 2,
    day: 29,
  });
  assert.throws(() => validateDate({ day: 0 }));
  assert.throws(() => validateDate({ month: 13 }));
});
test("undated and partial memories order", () => {
  assert.ok(dateKey({ year: 2023 }) < dateKey({ year: 2023, month: 1 }));
  assert.ok(dateKey({ year: 2024 }) < dateKey({ day: 1 }));
  const a = { _id: "a", date: {}, content: "", photos: [], createdAt: "2023" },
    b = { ...a, _id: "b", date: { year: 2024 } };
  assert.deepEqual(
    sortMemories([a, b]).map((m) => m._id),
    ["b", "a"],
  );
});

test("legacy and hashed passwords continue working", async () => {
  const { hashPassword, verifyPassword } = await import("../src/password");
  const hash = await hashPassword("memory-pass-123");
  assert.equal(await verifyPassword("memory-pass-123", hash), true);
  assert.equal(await verifyPassword("wrong", hash), false);
  assert.equal(await verifyPassword("legacy", "legacy"), true);
});
test("private image storage creates original and previews", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dir = await mkdtemp(join(tmpdir(), "our-story-test-"));
  process.env.STORY_STORAGE_DIR = dir;
  try {
    const { default: sharp } = await import("sharp");
    const { savePhoto, readImage, readLocalImage, removePhoto } = await import(
      "../lib/storage"
    );
    const input = await sharp({
      create: { width: 24, height: 24, channels: 3, background: "#c19c9f" },
    })
      .png()
      .toBuffer();
    const photo = await savePhoto(
      new File([new Uint8Array(input)], "test.png", { type: "image/png" }),
    );
    assert.deepEqual(await readImage(photo.id, "original"), input);
    assert.equal(
      (await sharp(await readImage(photo.id, "thumb")).metadata()).format,
      "webp",
    );
    await removePhoto(photo.id);

    // A truncated PNG can pass metadata inspection but fail during pixel decode.
    const truncated = input.subarray(0, input.length - 25);
    assert.equal((await sharp(truncated).metadata()).format, "png");
    await assert.rejects(
      savePhoto(new File([new Uint8Array(truncated)], "broken.png")),
      { status: 400, message: /Không đọc được ảnh/ },
    );
    await assert.rejects(readLocalImage(photo.id, "preview"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("Drive sync verifies all versions before committing and cleaning local files", async () => {
  const { transferPhoto } = await import("../lib/photo-transfer");
  const events: string[] = [];
  await transferPhoto(
    async (v) => {
      events.push(v);
    },
    async () => {
      events.push("commit");
    },
    async () => {
      events.push("cleanup");
    },
  );
  assert.deepEqual(events, [
    "original",
    "preview",
    "thumb",
    "commit",
    "cleanup",
  ]);
});
test("failed Drive transfer or database commit never cleans local files", async () => {
  const { transferPhoto } = await import("../lib/photo-transfer");
  let deleted = false,
    committed = false;
  await assert.rejects(
    transferPhoto(
      async (v) => {
        if (v === "preview") throw Error("network");
      },
      async () => {
        committed = true;
      },
      async () => {
        deleted = true;
      },
    ),
  );
  assert.equal(committed, false);
  assert.equal(deleted, false);
  await assert.rejects(
    transferPhoto(
      async () => {},
      async () => {
        throw Error("database");
      },
      async () => {
        deleted = true;
      },
    ),
  );
  assert.equal(deleted, false);
});
test("Drive confirmation rejects mismatched checksum, size or ID", async () => {
  const { verifyDriveFile } = await import("../lib/google-drive-storage");
  const { createHash } = await import("node:crypto");
  const buffer = Buffer.from("private image");
  const result = {
    id: "id123",
    size: String(buffer.length),
    md5Checksum: createHash("md5").update(buffer).digest("hex"),
  };
  assert.doesNotThrow(() => verifyDriveFile(result, "id123", buffer));
  assert.throws(() =>
    verifyDriveFile({ ...result, size: "1" }, "id123", buffer),
  );
  assert.throws(() =>
    verifyDriveFile({ ...result, md5Checksum: "bad" }, "id123", buffer),
  );
  assert.throws(() =>
    verifyDriveFile({ ...result, id: "other" }, "id123", buffer),
  );
});
test("Drive retry uses preallocated ID and verifies existing uploaded file on conflict", async () => {
  const { uploadVerified } = await import("../lib/google-drive-storage");
  const { createHash } = await import("node:crypto");
  const bytes = Buffer.from("image bytes");
  const oldFetch = globalThis.fetch;
  const keys = [
    "GOOGLE_DRIVE_CLIENT_ID",
    "GOOGLE_DRIVE_CLIENT_SECRET",
    "GOOGLE_DRIVE_REFRESH_TOKEN",
    "GOOGLE_DRIVE_ROOT_FOLDER",
  ];
  const old = keys.map((k) => process.env[k]);
  const seen: string[] = [];
  try {
    keys.forEach((k) => (process.env[k] = "test-value"));
    globalThis.fetch = async (url, init) => {
      const path = String(url);
      seen.push(path);
      if (path.includes("oauth2.googleapis.com"))
        return Response.json({ access_token: "mock-token", expires_in: 3600 });
      if (path.includes("/upload/")) {
        assert.equal(
          new Headers(init?.headers).get("Authorization"),
          "Bearer mock-token",
        );
        assert.ok(
          Buffer.from(init?.body as Uint8Array).includes(
            Buffer.from('"id":"fixed-id"'),
          ),
        );
        return new Response(null, { status: 409 });
      }
      assert.ok(path.includes("/files/fixed-id"));
      return Response.json({
        id: "fixed-id",
        size: String(bytes.length),
        md5Checksum: createHash("md5").update(bytes).digest("hex"),
      });
    };
    await uploadVerified("fixed-id", "photo.jpg", "image/jpeg", bytes);
    assert.equal(seen.length, 3);
  } finally {
    globalThis.fetch = oldFetch;
    keys.forEach((k, i) => {
      if (old[i] === undefined) delete process.env[k];
      else process.env[k] = old[i];
    });
  }
});
test("Drive health handles quota, permissions, and OAuth failures without exposing credentials", async () => {
  const { probeDriveHealth, parseDriveQuota } = await import(
    "../lib/google-drive-storage"
  );
  assert.deepEqual(parseDriveQuota({ usage: "9", limit: "10" }), {
    used: 9,
    limit: 10,
    remaining: 1,
  });
  assert.deepEqual(parseDriveQuota({ usage: "4" }), {
    used: 4,
    limit: null,
    remaining: null,
  });
  assert.equal(parseDriveQuota({ usage: "invalid" }), null);
  const keys = [
    "GOOGLE_DRIVE_CLIENT_ID",
    "GOOGLE_DRIVE_CLIENT_SECRET",
    "GOOGLE_DRIVE_REFRESH_TOKEN",
    "GOOGLE_DRIVE_ROOT_FOLDER",
  ];
  const old = keys.map((key) => process.env[key]);
  const oldFetch = globalThis.fetch;
  try {
    keys.forEach((key) => delete process.env[key]);
    assert.equal((await probeDriveHealth()).status, "unconfigured");
    keys.forEach((key) => (process.env[key] = "secret-for-test"));
    let mode = "healthy";
    globalThis.fetch = async (url, init) => {
      const path = String(url);
      if (path.includes("oauth2.googleapis.com")) {
        if (mode === "oauth")
          return Response.json(
            { error_description: "secret-for-test" },
            { status: 400 },
          );
        return Response.json({
          access_token: "mock-health-token",
          expires_in: 3600,
        });
      }
      assert.equal(init?.method || "GET", "GET");
      if (path.includes("/about?"))
        return Response.json({
          storageQuota: { usage: mode === "full" ? "100" : "20", limit: "100" },
        });
      return Response.json({
        mimeType: "application/vnd.google-apps.folder",
        capabilities: { canAddChildren: mode !== "readonly" },
      });
    };
    assert.equal((await probeDriveHealth()).status, "healthy");
    mode = "full";
    assert.equal((await probeDriveHealth()).reason, "quota_full");
    mode = "readonly";
    assert.equal((await probeDriveHealth()).reason, "folder_readonly");
    mode = "oauth";
    const health = await probeDriveHealth();
    assert.equal(health.reason, "oauth_failed");
    assert.ok(!JSON.stringify(health).includes("secret-for-test"));
  } finally {
    globalThis.fetch = oldFetch;
    keys.forEach((key, i) => {
      if (old[i] === undefined) delete process.env[key];
      else process.env[key] = old[i];
    });
  }
});
test("new and legacy non-admin accounts are pending by default", async () => {
  const { canAccess, accessStatus, isAdmin } = await import("../lib/access");
  for (const role of ["PARENT", "TEACHER", "SCHOOL_ADMIN", "USER"]) {
    assert.equal(accessStatus({ role }), "pending");
    assert.equal(canAccess({ role }), false);
    assert.equal(isAdmin({ role }), false);
  }
  assert.equal(canAccess(null), false);
  assert.equal(canAccess({ role: "PARENT", accessStatus: "pending" }), false);
  assert.equal(canAccess({ role: "PARENT", accessStatus: "invalid" }), false);
});
test("approval grants content access, revocation removes it, and admin management stays exclusive", async () => {
  const { canAccess, isAdmin, accessStatus, accessTarget } = await import(
    "../lib/access"
  );
  const user = {
    id: "u",
    name: "Name",
    email: "u@example.test",
    role: "PARENT",
    accessStatus: "pending",
  };
  assert.equal(accessTarget(user), "/pending");
  user.accessStatus = "approved";
  assert.equal(canAccess(user), true);
  assert.equal(isAdmin(user), false);
  assert.equal(accessTarget(user), "/timeline");
  user.accessStatus = "revoked";
  assert.equal(canAccess(user), false);
  assert.equal(accessTarget(user), "/pending");
  assert.equal(canAccess({ role: "ADMIN", accessStatus: "pending" }), true);
  assert.equal(isAdmin({ role: "ADMIN" }), true);
  assert.equal(accessStatus({ role: "ADMIN" }), "approved");
});
