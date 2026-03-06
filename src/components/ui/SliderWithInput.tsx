"use client";

import { useState, useEffect } from "react";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  suffix?: string;
}

export function SliderWithInput({
  label,
  value,
  min,
  max,
  step,
  onChange,
  suffix = "",
}: Props) {
  const [inputVal, setInputVal] = useState(String(value));

  useEffect(() => {
    setInputVal(String(value));
  }, [value]);

  function handleSliderChange(e: React.ChangeEvent<HTMLInputElement>) {
    const num = parseFloat(e.target.value);
    onChange(num);
    setInputVal(String(num));
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    setInputVal(e.target.value);
  }

  function handleInputBlur() {
    const cleaned = inputVal.replace(",", ".");
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num >= min && num <= max) {
      onChange(Math.round(num * 1000) / 1000);
      setInputVal(String(Math.round(num * 1000) / 1000));
    } else {
      setInputVal(String(value));
    }
  }

  const pct = ((value - min) / (max - min)) * 100;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-gray-700">{label}</label>
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={inputVal}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            className="w-20 text-right px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
          />
          {suffix && (
            <span className="text-sm text-gray-500 font-medium">{suffix}</span>
          )}
        </div>
      </div>
      <div className="relative flex items-center h-6">
        <div className="absolute w-full h-2 bg-gray-200 rounded-full" />
        <div
          className="absolute h-2 bg-blue-500 rounded-full"
          style={{ width: `${pct}%` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={handleSliderChange}
          className="absolute w-full h-2 appearance-none bg-transparent cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-blue-600 [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-md"
        />
      </div>
      <div className="flex justify-between text-xs text-gray-400 font-mono">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}
