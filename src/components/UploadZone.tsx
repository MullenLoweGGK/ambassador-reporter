"use client";

import { useRef, useState, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import type { ScreenshotFile } from "@/types";

interface Props {
  onAdd: (files: ScreenshotFile[]) => void;
}

export function UploadZone({ onAdd }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  function fileToScreenshot(file: File): Promise<ScreenshotFile> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        resolve({
          id: uuidv4(),
          filename: file.name,
          dataUrl: e.target?.result as string,
          assignedToOutputId: null,
          uploadedAt: Date.now(),
        });
      };
      reader.readAsDataURL(file);
    });
  }

  async function processFiles(fileList: FileList | File[]) {
    const imageFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/")
    );
    const screenshots = await Promise.all(imageFiles.map(fileToScreenshot));
    onAdd(screenshots);
  }

  const handleDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragging(false);
      await processFiles(e.dataTransfer.files);
    },
    []
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await processFiles(e.target.files);
      e.target.value = "";
    }
  };

  return (
    <div
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onClick={() => inputRef.current?.click()}
      className={`relative flex flex-col items-center justify-center gap-3 p-10 border-2 border-dashed rounded-2xl cursor-pointer transition-all select-none ${
        isDragging
          ? "border-blue-500 bg-blue-50 scale-[1.01]"
          : "border-gray-300 bg-gray-50 hover:border-blue-400 hover:bg-blue-50/50"
      }`}
    >
      <div className="w-14 h-14 rounded-full bg-blue-100 flex items-center justify-center">
        <svg
          className="w-7 h-7 text-blue-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
          />
        </svg>
      </div>
      <div className="text-center">
        <p className="font-semibold text-gray-700">
          Pretiahnite screenshoty sem
        </p>
        <p className="text-sm text-gray-500 mt-1">
          alebo kliknite pre výber súborov (PNG, JPG, WEBP)
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFileInput}
      />
    </div>
  );
}
