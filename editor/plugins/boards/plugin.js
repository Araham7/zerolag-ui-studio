/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Built-in boards. Each board says which toolkit edition it uses: the
 * Arduino AVR boards (2 to 8 KB RAM) get zerolag-ui lite on a 1-bit OLED.
 * dpi = pixels per inch of the panel (pixels on the diagonal / diagonal in
 * inches), used for a grid in mm or inches. The user can change it in
 * Properties (display.dpi). 7" for the 1024x600 Linux panel and 6.5" for
 * the phone are typical sizes; "Custom screen" starts at 160 dpi.
 * shape = the display shape the panel shows (see docs/display-shapes.md);
 * no shape = a rectangle. The GC9A01 round panel is 240 x 240 pixels in
 * memory and shows a circle of 1.28" diameter: 240 / 1.28 = 188 dpi. */

const boards = [
	{ id: 'esp32-ili9341-240x320', dpi: 143, name: 'ESP32 + ILI9341 2.8"', chip: 'ESP32', flash: 4096, ram: 520, w: 240, h: 320, color: 'rgb565', touch: true, toolkit: 'zerolag-ui' },
	{ id: 'esp32s3-st7796-320x480', dpi: 165, name: 'ESP32-S3 + ST7796 3.5"', chip: 'ESP32-S3', flash: 8192, ram: 512, w: 320, h: 480, color: 'rgb565', touch: true, toolkit: 'zerolag-ui' },
	{ id: 'rp2040-st7789-240x240', dpi: 261, name: 'RP2040 + ST7789 1.3"', chip: 'RP2040', flash: 2048, ram: 264, w: 240, h: 240, color: 'rgb565', touch: false, toolkit: 'zerolag-ui' },
	{ id: 'esp32-gc9a01-240x240-round', dpi: 188, name: 'ESP32 + GC9A01 1.28" round', chip: 'ESP32', flash: 4096, ram: 520, w: 240, h: 240, color: 'rgb565', touch: false, toolkit: 'zerolag-ui', shape: { type: 'circle' } },
	{ id: 'stm32f429-disco-240x320', dpi: 167, name: 'STM32F429 Discovery', chip: 'STM32F429', flash: 2048, ram: 256, w: 240, h: 320, color: 'rgb565', touch: true, toolkit: 'zerolag-ui' },
	{ id: 'rpi-dsi-800x480', dpi: 133, name: 'Raspberry Pi + 7" DSI', chip: 'BCM2711', flash: 0, ram: 1048576, w: 800, h: 480, color: 'xrgb8888', touch: true, toolkit: 'zerolag-ui' },
	{ id: 'linux-fb-1024x600', dpi: 170, name: 'Linux framebuffer 1024x600', chip: 'Linux', flash: 0, ram: 1048576, w: 1024, h: 600, color: 'xrgb8888', touch: true, toolkit: 'zerolag-ui' },
	{ id: 'zerolag-os-phone-720x1600', dpi: 270, name: 'ZeroLag OS phone', chip: 'ARM64', flash: 0, ram: 4194304, w: 720, h: 1600, color: 'xrgb8888', touch: true, toolkit: 'zerolag-ui' },
	{ id: 'uno-ssd1306-128x64', dpi: 149, name: 'Arduino Uno + SSD1306', chip: 'ATmega328P', flash: 32, ram: 2, w: 128, h: 64, color: 'mono', touch: false, toolkit: 'zerolag-ui-lite' },
	{ id: 'nano-ssd1306-128x32', dpi: 145, name: 'Arduino Nano + SSD1306 0.91"', chip: 'ATmega328P', flash: 32, ram: 2, w: 128, h: 32, color: 'mono', touch: false, toolkit: 'zerolag-ui-lite' },
	{ id: 'mega-sh1106-128x64', dpi: 110, name: 'Arduino Mega + SH1106 1.3"', chip: 'ATmega2560', flash: 256, ram: 8, w: 128, h: 64, color: 'mono', touch: false, toolkit: 'zerolag-ui-lite' },
	{ id: 'custom', dpi: 160, name: 'Custom screen', chip: '', flash: 0, ram: 0, w: 320, h: 240, color: 'rgb565', touch: true, toolkit: 'zerolag-ui', custom: true },
];

export function register(api) {
	for (const b of boards) api.registerBoard(b);
}
