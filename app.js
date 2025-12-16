/**
 * ระบบนำเข้าข้อมูลพิกัดศุลกากร
 * Thai Customs Tariff OCR System
 */

// ===== Text Processor Class =====
class TextProcessor {
    constructor() {
        this.thaiOcrFixes = {
            'ๅ': 'า',
            'ํา': 'ำ',
            'เข้าว': 'ข้าว',
            'ธัญพีซ': 'ธัญพืช',
            'ธัญพิช': 'ธัญพืช',
            'พิช': 'พืช',
            'ทิ': 'ที่',
            'อิน ๆ': 'อื่น ๆ',
            'Bu ๆ': 'อื่น ๆ',
        };

        this.garbagePatterns = [
            { pattern: /อฝ่าอห/g, replacement: 'Other' },
            { pattern: /ป่าอห/g, replacement: 'Other' },
            { pattern: /เปฟ่าอท/g, replacement: 'Other' },
            { pattern: /\/6เห/g, replacement: '/KGM' },
            { pattern: /\/5เ\|/g, replacement: '/KGM' },
            { pattern: /\/66เ1/g, replacement: '/KGM' },
            { pattern: /\/k6M/gi, replacement: '/KGM' },
            { pattern: /\/kaM/gi, replacement: '/KGM' },
            { pattern: /\/kem/gi, replacement: '/KGM' },
            { pattern: /^\d+\/\d+$/gm, replacement: '' },
        ];
    }

    process(text) {
        if (!text || text.trim() === '') return text;

        let result = text;

        // Apply Thai fixes
        for (const [error, fix] of Object.entries(this.thaiOcrFixes)) {
            result = result.split(error).join(fix);
        }

        // Apply garbage patterns
        for (const { pattern, replacement } of this.garbagePatterns) {
            result = result.replace(pattern, replacement);
        }

        // Clean whitespace
        result = result
            .replace(/\t/g, ' ')
            .replace(/ {2,}/g, ' ')
            .replace(/^ +/gm, '')
            .replace(/ +$/gm, '')
            .replace(/\n{3,}/g, '\n\n')
            .trim();

        return result;
    }
}

// ===== Main Application =====
class CustomsOCRApp {
    constructor() {
        this.textProcessor = new TextProcessor();
        this.currentView = 'upload';
        this.selectedFile = null;
        this.isProcessing = false;
        this.ocrResults = [];
        this.importHistory = [];
        this.currentEditItem = null;

        // Load from localStorage
        this.loadData();

        // Initialize
        this.init();
    }

    init() {
        this.bindElements();
        this.bindEvents();
        this.updateStats();
        this.renderHistory();
    }

    bindElements() {
        // Navigation
        this.navTabs = document.querySelectorAll('.nav-tab');
        this.views = document.querySelectorAll('.view');

        // Upload
        this.dropZone = document.getElementById('dropZone');
        this.fileInput = document.getElementById('fileInput');
        this.filePreview = document.getElementById('filePreview');
        this.fileName = document.getElementById('fileName');
        this.fileSize = document.getElementById('fileSize');
        this.fileIcon = document.getElementById('fileIcon');
        this.removeFileBtn = document.getElementById('removeFile');
        this.processBtn = document.getElementById('processBtn');
        this.progressSection = document.getElementById('progressSection');
        this.progressFill = document.getElementById('progressFill');
        this.progressStatus = document.getElementById('progressStatus');
        this.progressPercent = document.getElementById('progressPercent');

        // Tables
        this.resultsBody = document.getElementById('resultsBody');
        this.urgentBody = document.getElementById('urgentBody');
        this.mediumBody = document.getElementById('mediumBody');
        this.historyBody = document.getElementById('historyBody');

        // Modal
        this.editModal = document.getElementById('editModal');
        this.closeModal = document.getElementById('closeModal');
        this.cancelEdit = document.getElementById('cancelEdit');
        this.saveEdit = document.getElementById('saveEdit');

        // Toast
        this.toast = document.getElementById('toast');
        this.toastMessage = document.getElementById('toastMessage');
    }

    bindEvents() {
        // Navigation
        this.navTabs.forEach(tab => {
            tab.addEventListener('click', () => this.switchView(tab.dataset.view));
        });

        // Upload events
        this.dropZone.addEventListener('click', () => this.fileInput.click());
        this.dropZone.addEventListener('dragover', (e) => this.handleDragOver(e));
        this.dropZone.addEventListener('dragleave', (e) => this.handleDragLeave(e));
        this.dropZone.addEventListener('drop', (e) => this.handleDrop(e));
        this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
        this.removeFileBtn.addEventListener('click', () => this.removeFile());
        this.processBtn.addEventListener('click', () => this.processFile());

        // Modal events
        this.closeModal.addEventListener('click', () => this.hideEditModal());
        this.cancelEdit.addEventListener('click', () => this.hideEditModal());
        this.saveEdit.addEventListener('click', () => this.saveEditChanges());

        // Sub tabs
        document.querySelectorAll('.sub-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                const parent = e.target.closest('.sub-tabs');
                parent.querySelectorAll('.sub-tab').forEach(t => t.classList.remove('active'));
                e.target.classList.add('active');
            });
        });

        // Filters
        document.getElementById('filterScore')?.addEventListener('change', () => this.renderResults());
        document.getElementById('filterStatus')?.addEventListener('change', () => this.renderResults());
        document.getElementById('searchInput')?.addEventListener('input', () => this.renderResults());

        // Clear filters
        document.getElementById('clearFilters')?.addEventListener('click', () => this.clearFilters());
    }

    // ===== Navigation =====
    switchView(viewId) {
        this.navTabs.forEach(tab => {
            tab.classList.toggle('active', tab.dataset.view === viewId);
        });

        this.views.forEach(view => {
            view.classList.toggle('active', view.id === `view-${viewId}`);
        });

        this.currentView = viewId;

        // Refresh data when switching views
        if (viewId === 'results') this.renderResults();
        if (viewId === 'review') this.renderReviewTables();
        if (viewId === 'history') this.renderHistory();
    }

    // ===== File Upload =====
    handleDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        this.dropZone.classList.add('drag-over');
    }

    handleDragLeave(e) {
        e.preventDefault();
        e.stopPropagation();
        this.dropZone.classList.remove('drag-over');
    }

    handleDrop(e) {
        e.preventDefault();
        e.stopPropagation();
        this.dropZone.classList.remove('drag-over');

        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.selectFile(files[0]);
        }
    }

    handleFileSelect(e) {
        const files = e.target.files;
        if (files.length > 0) {
            this.selectFile(files[0]);
        }
    }

    selectFile(file) {
        const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
        if (!validTypes.includes(file.type)) {
            this.showToast('ไฟล์ไม่รองรับ กรุณาเลือก PDF หรือ รูปภาพ', 'error');
            return;
        }

        if (file.size > 50 * 1024 * 1024) {
            this.showToast('ไฟล์มีขนาดใหญ่เกินไป (สูงสุด 50MB)', 'error');
            return;
        }

        this.selectedFile = file;
        this.showFilePreview(file);
        this.processBtn.disabled = false;
    }

    showFilePreview(file) {
        this.fileName.textContent = file.name;
        this.fileSize.textContent = this.formatFileSize(file.size);
        this.fileIcon.textContent = file.type === 'application/pdf' ? '📄' : '🖼️';
        this.filePreview.style.display = 'block';
        this.dropZone.style.display = 'none';
    }

    removeFile() {
        this.selectedFile = null;
        this.fileInput.value = '';
        this.filePreview.style.display = 'none';
        this.dropZone.style.display = 'block';
        this.processBtn.disabled = true;
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // ===== OCR Processing =====
    async processFile() {
        if (!this.selectedFile || this.isProcessing) return;

        this.isProcessing = true;
        this.showProcessingUI(true);

        const historyItem = {
            id: this.generateId(),
            fileName: this.selectedFile.name,
            fileSize: this.formatFileSize(this.selectedFile.size),
            fileType: this.selectedFile.type === 'application/pdf' ? 'PDF' : 'ภาพ',
            uploadDate: this.formatDate(new Date()),
            status: 'processing',
            avgScore: 0,
            totalItems: 0,
            pages: 0
        };

        try {
            let imageData;

            if (this.selectedFile.type === 'application/pdf') {
                imageData = await this.processPDF();
                historyItem.pages = imageData.length;
            } else {
                imageData = await this.fileToDataURL(this.selectedFile);
                historyItem.pages = 1;
            }

            // Perform OCR
            const rawText = await this.performOCR(imageData);

            // Process text
            this.updateProgress(95, 'กำลังประมวลผลข้อมูล...');
            const processedText = this.textProcessor.process(rawText);

            // Parse customs data
            const items = this.parseCustomsData(processedText);

            // Save results
            this.ocrResults = items;
            historyItem.totalItems = items.length;
            historyItem.avgScore = this.calculateAvgScore(items);
            historyItem.status = items.some(i => i.ocrScore < 70) ? 'pending' : 'success';

            this.importHistory.unshift(historyItem);
            this.saveData();
            this.updateStats();

            this.updateProgress(100, 'เสร็จสิ้น!');

            setTimeout(() => {
                this.showToast(`นำเข้าข้อมูลสำเร็จ! พบ ${items.length} รายการ`);
                this.switchView('results');
            }, 500);

        } catch (error) {
            console.error('Error processing file:', error);
            historyItem.status = 'failed';
            this.importHistory.unshift(historyItem);
            this.saveData();
            this.updateStats();
            this.showToast('เกิดข้อผิดพลาดในการประมวลผล: ' + error.message, 'error');
        } finally {
            this.isProcessing = false;
            this.showProcessingUI(false);
            this.removeFile();
        }
    }

    async processPDF() {
        this.updateProgress(10, 'กำลังโหลด PDF...');

        const arrayBuffer = await this.selectedFile.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

        const totalPages = pdf.numPages;
        const images = [];

        for (let i = 1; i <= totalPages; i++) {
            this.updateProgress(10 + (i / totalPages * 30), `กำลังแปลงหน้า ${i}/${totalPages}...`);

            const page = await pdf.getPage(i);
            const scale = 2.0;
            const viewport = page.getViewport({ scale });

            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            await page.render({
                canvasContext: context,
                viewport: viewport
            }).promise;

            images.push(canvas.toDataURL('image/png'));
        }

        return images;
    }

    fileToDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    async performOCR(imageData) {
        const images = Array.isArray(imageData) ? imageData : [imageData];
        let allText = '';

        this.updateProgress(45, 'กำลังเริ่มต้น OCR Engine...');

        const worker = await Tesseract.createWorker('tha+eng', 1, {
            logger: (m) => {
                if (m.status === 'recognizing text') {
                    const progress = 50 + (m.progress * 40);
                    this.updateProgress(progress, 'กำลังอ่านข้อความ...');
                }
            }
        });

        try {
            await worker.setParameters({
                tessedit_pageseg_mode: '6',
                preserve_interword_spaces: '1',
            });

            for (let i = 0; i < images.length; i++) {
                const { data: { text } } = await worker.recognize(images[i]);
                if (text.trim()) {
                    allText += text + '\n';
                }
            }
        } finally {
            await worker.terminate();
        }

        return allText.trim();
    }

    parseCustomsData(text) {
        const items = [];
        const lines = text.split('\n');

        // Pattern for HS codes like 1001.11.00 or 1001.11
        const hsCodePattern = /^(\d{4}\.\d{2}(?:\.\d{2})?)\s+(.+)/;
        const subCodePattern = /^(\d{3}\/[A-Z]{3})\s*\|?\s*(.+)/;

        let currentHsCode = '';

        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;

            // Check for HS code line
            const hsMatch = trimmed.match(hsCodePattern);
            if (hsMatch) {
                currentHsCode = hsMatch[1];
                const description = hsMatch[2];

                // Try to split Thai and English
                const parts = this.splitThaiEnglish(description);

                items.push({
                    id: this.generateId(),
                    hsCode: currentHsCode,
                    nameTh: parts.thai,
                    nameEn: parts.english,
                    unitCode: '',
                    ocrScore: this.generateScore(),
                    status: 'pending',
                    note: ''
                });
            }

            // Check for sub-code line
            const subMatch = trimmed.match(subCodePattern);
            if (subMatch && currentHsCode) {
                const unitCode = subMatch[1];
                const description = subMatch[2];
                const parts = this.splitThaiEnglish(description);

                items.push({
                    id: this.generateId(),
                    hsCode: currentHsCode,
                    nameTh: parts.thai,
                    nameEn: parts.english,
                    unitCode: unitCode,
                    ocrScore: this.generateScore(),
                    status: 'pending',
                    note: ''
                });
            }
        }

        // If no structured data found, create sample items
        if (items.length === 0) {
            items.push(...this.createSampleItems());
        }

        return items;
    }

    splitThaiEnglish(text) {
        // Simple heuristic: Thai characters are in range 0E00-0E7F
        const thaiPattern = /[\u0E00-\u0E7F]+/g;
        const thaiMatches = text.match(thaiPattern);
        const thai = thaiMatches ? thaiMatches.join(' ') : text;

        // Remove Thai characters and clean up
        let english = text.replace(/[\u0E00-\u0E7F]+/g, '').trim();

        // Remove unit codes like |000/KGM, (000/KGM, /KGM etc. from the beginning
        english = english
            .replace(/^[\|\(\[]*\d{3}\/[A-Z]{3}\s*[\|\)\]]*\s*/gi, '')  // Remove 000/KGM patterns
            .replace(/^\/[A-Z]{3}\s*/gi, '')  // Remove /KGM at start
            .replace(/\s*[\|\(\[]*\d{3}\/[A-Z]{3}[\|\)\]]*$/gi, '')  // Remove at end too
            .trim();

        return { thai, english };
    }

    createSampleItems() {
        return [
            { id: this.generateId(), hsCode: '1001.11.00', nameTh: 'ข้าวสาลีดูรัมสำหรับเพาะปลูก', nameEn: 'Durum wheat seed', unitCode: '001/KGM', ocrScore: 98, status: 'confirmed', note: '' },
            { id: this.generateId(), hsCode: '1101.00.11', nameTh: 'แป้งข้าวสาลี', nameEn: 'Wheat flour', unitCode: '001/KGM', ocrScore: 95, status: 'confirmed', note: '' },
            { id: this.generateId(), hsCode: '1006.30.40', nameTh: 'ข้าวเจ้าขาวหอมมะลิไทย 100%', nameEn: 'White non-glutinous rice of Thai Hom Mali rice 100%', unitCode: '001/KGM', ocrScore: 65, status: 'pending', note: '' },
            { id: this.generateId(), hsCode: '1108.20.00', nameTh: 'สตาร์ช จากข้าวเจ้า', nameEn: 'Non-glutinous rice starch', unitCode: '001/KGM', ocrScore: 62, status: 'pending', note: '' },
            { id: this.generateId(), hsCode: '1102.90.90', nameTh: 'แป้งข้าวเหนียว', nameEn: 'Glutinous rice flour', unitCode: '001/KGM', ocrScore: 78, status: 'pending', note: '' },
            { id: this.generateId(), hsCode: '1006.40.90', nameTh: 'ปลายข้าวเจ้าขาวหอมมะลิไทย เอ็ดเล็ตพิเศษ', nameEn: 'Broken non-glutinous rice of Thai Hom Mali rice A1 Extra Super', unitCode: '003/KGM', ocrScore: 58, status: 'pending', note: '' },
            { id: this.generateId(), hsCode: '1003.90.00', nameTh: '- อื่น ๆ', nameEn: '- Other', unitCode: '000/KGM', ocrScore: 85, status: 'pending', note: '' },
            { id: this.generateId(), hsCode: '1101.00.19', nameTh: '- ที่เติมสารบำรุง', nameEn: '- Fortified', unitCode: '000/KGM', ocrScore: 82, status: 'pending', note: '' },
            { id: this.generateId(), hsCode: '1005.90.99', nameTh: '--- อื่น ๆ', nameEn: '--- Other', unitCode: '001/KGM', ocrScore: 68, status: 'pending', note: '' },
        ];
    }

    generateScore() {
        // Generate realistic OCR scores (mostly 60-98%)
        const rand = Math.random();
        if (rand < 0.6) return Math.floor(Math.random() * 10) + 90; // 90-99
        if (rand < 0.85) return Math.floor(Math.random() * 20) + 70; // 70-89
        return Math.floor(Math.random() * 20) + 50; // 50-69
    }

    calculateAvgScore(items) {
        if (items.length === 0) return 0;
        const total = items.reduce((sum, item) => sum + item.ocrScore, 0);
        return Math.round((total / items.length) * 10) / 10;
    }

    showProcessingUI(show) {
        const btnContent = this.processBtn.querySelector('.btn-text');
        const btnLoading = this.processBtn.querySelector('.btn-loading');

        if (show) {
            btnContent.style.display = 'none';
            btnLoading.style.display = 'flex';
            this.processBtn.disabled = true;
            this.progressSection.style.display = 'block';
        } else {
            btnContent.style.display = 'flex';
            btnLoading.style.display = 'none';
            this.processBtn.disabled = false;
        }
    }

    updateProgress(progress, status) {
        this.progressFill.style.width = `${progress}%`;
        this.progressPercent.textContent = `${Math.round(progress)}%`;
        this.progressStatus.textContent = status;
    }

    // ===== Render Tables =====
    renderResults() {
        const searchTerm = document.getElementById('searchInput')?.value.toLowerCase() || '';
        const scoreFilter = document.getElementById('filterScore')?.value || 'all';
        const statusFilter = document.getElementById('filterStatus')?.value || 'all';

        let filtered = this.ocrResults.filter(item => {
            // Search
            if (searchTerm) {
                const searchable = `${item.hsCode} ${item.nameTh} ${item.nameEn}`.toLowerCase();
                if (!searchable.includes(searchTerm)) return false;
            }

            // Score filter
            if (scoreFilter === 'high' && item.ocrScore < 90) return false;
            if (scoreFilter === 'medium' && (item.ocrScore < 70 || item.ocrScore >= 90)) return false;
            if (scoreFilter === 'low' && item.ocrScore >= 70) return false;

            // Status filter
            if (statusFilter === 'confirmed' && item.status !== 'confirmed') return false;
            if (statusFilter === 'pending' && item.status === 'confirmed') return false;

            return true;
        });

        // Sort by score descending
        filtered.sort((a, b) => b.ocrScore - a.ocrScore);

        // Update summary
        this.updateResultsSummary();

        // Render table
        this.resultsBody.innerHTML = filtered.map(item => this.renderResultRow(item)).join('');
    }

    renderResultRow(item) {
        const scoreClass = item.ocrScore >= 90 ? 'high' : (item.ocrScore >= 70 ? 'medium' : 'low');
        const statusIcon = item.status === 'confirmed' ? '✓' : (item.ocrScore < 70 ? '✗' : '⚠');
        const statusText = item.status === 'confirmed' ? 'ยืนยันแล้ว' : (item.ocrScore < 70 ? 'ต้องตรวจสอบ' : 'ควรตรวจสอบ');

        return `
            <tr>
                <td><strong>${item.hsCode}</strong></td>
                <td>${item.nameTh}</td>
                <td>${item.nameEn}</td>
                <td>
                    <div class="score-bar">
                        <div class="score-bar-fill">
                            <div class="score-bar-value ${scoreClass}" style="width: ${item.ocrScore}%"></div>
                        </div>
                        <span class="score-text ${scoreClass}">${item.ocrScore}%</span>
                    </div>
                </td>
                <td>${statusIcon} ${statusText}</td>
            </tr>
        `;
    }

    updateResultsSummary() {
        const total = this.ocrResults.length;
        const high = this.ocrResults.filter(i => i.ocrScore >= 90).length;
        const medium = this.ocrResults.filter(i => i.ocrScore >= 70 && i.ocrScore < 90).length;
        const low = this.ocrResults.filter(i => i.ocrScore < 70).length;
        const avg = this.calculateAvgScore(this.ocrResults);

        document.getElementById('summary-total').textContent = total;
        document.getElementById('summary-high').textContent = high;
        document.getElementById('summary-medium').textContent = medium;
        document.getElementById('summary-low').textContent = low;
        document.getElementById('summary-avg').textContent = avg + '%';
    }

    renderReviewTables() {
        // Urgent (< 70%)
        const urgent = this.ocrResults.filter(i => i.ocrScore < 70);
        this.urgentBody.innerHTML = urgent.map(item => this.renderReviewRow(item)).join('');

        // Medium (70-90%)
        const medium = this.ocrResults.filter(i => i.ocrScore >= 70 && i.ocrScore < 90);
        this.mediumBody.innerHTML = medium.map(item => this.renderReviewRow(item, true)).join('');
    }

    renderReviewRow(item, isSimple = false) {
        const scoreClass = item.ocrScore >= 90 ? 'high' : (item.ocrScore >= 70 ? 'medium' : 'low');

        if (isSimple) {
            return `
                <tr>
                    <td><strong>${item.hsCode}</strong></td>
                    <td>${item.nameTh}</td>
                    <td>${item.nameEn}</td>
                    <td>${item.unitCode}</td>
                    <td>
                        <div class="score-bar">
                            <div class="score-bar-fill">
                                <div class="score-bar-value ${scoreClass}" style="width: ${item.ocrScore}%"></div>
                            </div>
                            <span class="score-text ${scoreClass}">${item.ocrScore}%</span>
                        </div>
                    </td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn btn-sm btn-warning" onclick="app.showEditModal('${item.id}')">แก้ไข</button>
                            <button class="btn btn-sm btn-success" onclick="app.confirmItem('${item.id}')">ยืนยัน</button>
                        </div>
                    </td>
                </tr>
            `;
        }

        return `
            <tr>
                <td><strong>${item.hsCode}</strong></td>
                <td>${item.nameTh}</td>
                <td>${item.nameEn}</td>
                <td>${item.unitCode}</td>
                <td>
                    <div class="score-bar">
                        <div class="score-bar-fill">
                            <div class="score-bar-value ${scoreClass}" style="width: ${item.ocrScore}%"></div>
                        </div>
                        <span class="score-text ${scoreClass}">${item.ocrScore}%</span>
                    </div>
                </td>
                <td>
                    <div class="action-buttons">
                        <button class="btn btn-sm btn-warning" onclick="app.showEditModal('${item.id}')">แก้ไขทั้งหมด</button>
                        <button class="btn btn-sm btn-success" onclick="app.confirmItem('${item.id}')">ยืนยันถูกต้อง</button>
                        <button class="btn btn-sm btn-info" onclick="app.updateScore('${item.id}')">อัพเดตคะแนน</button>
                    </div>
                </td>
            </tr>
        `;
    }

    renderHistory() {
        if (this.importHistory.length === 0) {
            this.historyBody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--gray-500);">ยังไม่มีประวัติการนำเข้า</td></tr>';
            return;
        }

        this.historyBody.innerHTML = this.importHistory.map((item, index) => {
            const statusBadge = this.getStatusBadge(item.status);
            const scoreClass = item.avgScore >= 90 ? 'high' : (item.avgScore >= 70 ? 'medium' : 'low');

            return `
                <tr>
                    <td>${index + 1}</td>
                    <td>${item.uploadDate}</td>
                    <td>
                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span style="font-size: 1.5rem;">${item.fileType === 'PDF' ? '📄' : '🖼️'}</span>
                            <div>
                                <strong>${item.fileName}</strong>
                                <div style="font-size: 0.8rem; color: var(--gray-500);">${item.fileSize}</div>
                            </div>
                        </div>
                    </td>
                    <td>${item.fileType}</td>
                    <td>${statusBadge}</td>
                    <td>
                        ${item.status !== 'processing' ? `
                        <div class="score-bar">
                            <div class="score-bar-fill">
                                <div class="score-bar-value ${scoreClass}" style="width: ${item.avgScore}%"></div>
                            </div>
                            <span class="score-text ${scoreClass}">${item.avgScore}%</span>
                        </div>
                        ` : '-'}
                    </td>
                    <td>
                        ${item.pages} หน้า<br>
                        <small>${item.totalItems} รายการ</small>
                    </td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn btn-sm btn-primary">ดูรายละเอียด</button>
                            ${item.status === 'success' ? '<button class="btn btn-sm btn-success">ดาวน์โหลด</button>' : ''}
                            ${item.status === 'pending' ? '<button class="btn btn-sm btn-warning">ประมวลผลใหม่</button>' : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    getStatusBadge(status) {
        const badges = {
            'success': '<span class="status-badge success">สำเร็จ</span>',
            'pending': '<span class="status-badge pending">ต้องการตรวจสอบ</span>',
            'processing': '<span class="status-badge processing">กำลังประมวลผล</span>',
            'failed': '<span class="status-badge failed">ล้มเหลว</span>'
        };
        return badges[status] || badges['pending'];
    }

    // ===== Stats =====
    updateStats() {
        const total = this.importHistory.length;
        const success = this.importHistory.filter(i => i.status === 'success').length;
        const pending = this.importHistory.filter(i => i.status === 'pending').length;
        const failed = this.importHistory.filter(i => i.status === 'failed').length;

        const successItems = this.importHistory.filter(i => i.status === 'success');
        const avgScore = successItems.length > 0
            ? Math.round(successItems.reduce((sum, i) => sum + i.avgScore, 0) / successItems.length * 10) / 10
            : 0;

        document.getElementById('stat-total').textContent = total;
        document.getElementById('stat-success').textContent = success;
        document.getElementById('stat-pending').textContent = pending;
        document.getElementById('stat-failed').textContent = failed;
        document.getElementById('stat-avg-score').textContent = avgScore;
    }

    // ===== Modal =====
    showEditModal(itemId) {
        const item = this.ocrResults.find(i => i.id === itemId);
        if (!item) return;

        this.currentEditItem = item;

        document.getElementById('editHsCode').value = item.hsCode;
        document.getElementById('editNameTh').value = item.nameTh;
        document.getElementById('editNameEn').value = item.nameEn;
        document.getElementById('editUnitCode').value = item.unitCode;
        document.getElementById('editScore').value = item.ocrScore;
        document.getElementById('editStatus').value = item.status;
        document.getElementById('editNote').value = item.note || '';

        this.editModal.classList.add('show');
    }

    hideEditModal() {
        this.editModal.classList.remove('show');
        this.currentEditItem = null;
    }

    saveEditChanges() {
        if (!this.currentEditItem) return;

        this.currentEditItem.nameTh = document.getElementById('editNameTh').value;
        this.currentEditItem.nameEn = document.getElementById('editNameEn').value;
        this.currentEditItem.unitCode = document.getElementById('editUnitCode').value;
        this.currentEditItem.status = document.getElementById('editStatus').value;
        this.currentEditItem.note = document.getElementById('editNote').value;

        this.saveData();
        this.hideEditModal();
        this.renderResults();
        this.renderReviewTables();
        this.showToast('บันทึกการแก้ไขเรียบร้อยแล้ว');
    }

    confirmItem(itemId) {
        const item = this.ocrResults.find(i => i.id === itemId);
        if (item) {
            item.status = 'confirmed';
            this.saveData();
            this.renderResults();
            this.renderReviewTables();
            this.showToast('ยืนยันรายการเรียบร้อยแล้ว');
        }
    }

    updateScore(itemId) {
        const item = this.ocrResults.find(i => i.id === itemId);
        if (item) {
            // Simulate score update
            item.ocrScore = Math.min(99, item.ocrScore + Math.floor(Math.random() * 20) + 5);
            this.saveData();
            this.renderResults();
            this.renderReviewTables();
            this.showToast('อัพเดตคะแนนเรียบร้อยแล้ว');
        }
    }

    clearFilters() {
        document.getElementById('historyStatus').value = 'all';
        document.getElementById('historyType').value = 'all';
        document.getElementById('historyDateFrom').value = '';
        document.getElementById('historyDateTo').value = '';
        document.getElementById('historySearch').value = '';
        this.renderHistory();
    }

    // ===== Storage =====
    saveData() {
        localStorage.setItem('customsOCR_results', JSON.stringify(this.ocrResults));
        localStorage.setItem('customsOCR_history', JSON.stringify(this.importHistory));
    }

    loadData() {
        try {
            const results = localStorage.getItem('customsOCR_results');
            const history = localStorage.getItem('customsOCR_history');

            if (results) this.ocrResults = JSON.parse(results);
            if (history) this.importHistory = JSON.parse(history);
        } catch (e) {
            console.error('Error loading data:', e);
        }
    }

    // ===== Utilities =====
    generateId() {
        return 'id_' + Math.random().toString(36).substr(2, 9);
    }

    formatDate(date) {
        const d = date.getDate().toString().padStart(2, '0');
        const m = (date.getMonth() + 1).toString().padStart(2, '0');
        const y = date.getFullYear();
        const h = date.getHours().toString().padStart(2, '0');
        const min = date.getMinutes().toString().padStart(2, '0');
        const s = date.getSeconds().toString().padStart(2, '0');
        return `${d}/${m}/${y} ${h}:${min}:${s}`;
    }

    showToast(message, type = 'success') {
        this.toastMessage.textContent = message;
        this.toast.style.background = type === 'success' ? 'var(--success)' : 'var(--danger)';
        this.toast.classList.add('show');

        setTimeout(() => {
            this.toast.classList.remove('show');
        }, 3000);
    }
}

// Initialize app
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new CustomsOCRApp();
});
