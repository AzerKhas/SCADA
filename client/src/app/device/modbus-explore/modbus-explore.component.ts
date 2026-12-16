import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, takeUntil } from 'rxjs';
import { Device, ModbusTagType, Tag } from '../../_models/device';
import { HmiService } from '../../_services/hmi.service';

/**
 * custom-SCADA: explore a Modbus slave (RTU or TCP) once connected: scan a range to find the blocks that answer,
 * read the registers / bits and create tags by naming the addresses.
 * A bit of a register (40007.15) becomes a UInt16 tag with the read expression (this >> bit) & 1.
 */
@Component({
    selector: 'app-modbus-explore',
    templateUrl: './modbus-explore.component.html',
    styleUrls: ['../s7-import/s7-import.component.scss']
})
export class ModbusExploreComponent implements OnInit, OnDestroy {

    static readonly AREAS: ModbusArea[] = [
        { key: 'holding', label: 'Holding Registers (4x)', base: 400000, bits: false },
        { key: 'input', label: 'Input Registers (3x)', base: 300000, bits: false },
        { key: 'coil', label: 'Coils (0x)', base: 0, bits: true },
        { key: 'discrete', label: 'Discrete Inputs (1x)', base: 100000, bits: true }
    ];
    static readonly WORDS = { Int16: 1, UInt16: 1, Int32: 2, UInt32: 2, Float32: 2 };

    areas = ModbusExploreComponent.AREAS;
    area = this.areas[0];
    query = { start: 1, count: 32, scanCount: 1000, block: 100 };
    loading = false;
    error = '';
    blocks: ModbusBlock[] = [];
    start = 1;
    values: number[] = [];
    readArea = this.area;
    tagTypes = Object.keys(ModbusTagType);
    form = { name: '', type: 'UInt16', address: 1, bit: -1 };
    formError = '';
    pending: ModbusExploreVariable[] = [];
    private destroy$ = new Subject<void>();

    constructor(public dialogRef: MatDialogRef<ModbusExploreComponent>,
                private hmiService: HmiService,
                @Inject(MAT_DIALOG_DATA) public data: ModbusExploreData) {
    }

    ngOnInit() {
        this.hmiService.onDeviceBrowse.pipe(takeUntil(this.destroy$)).subscribe(message => {
            if (message?.device !== this.data.device.id || !message.node?.modbusExplore) {
                return;
            }
            this.loading = false;
            if (message.error) {
                this.error = typeof message.error === 'string' ? message.error : (message.error.message || JSON.stringify(message.error));
            } else if (message.result?.cmd === 'scan') {
                this.blocks = message.result.blocks || [];
                this.error = this.blocks.some(b => b.ok) ? '' : (this.blocks[0]?.error || 'device.modbusexplore-nothing');
            } else if (message.result?.cmd === 'read') {
                this.readArea = this.areas.find(a => a.key === message.result.area) || this.area;
                this.start = message.result.start;
                this.values = message.result.values || [];
                this.form.address = this.start;
                this.form.type = this.readArea.bits ? 'Bool' : 'UInt16';
            }
        });
    }

    ngOnDestroy() {
        this.destroy$.next(null);
        this.destroy$.complete();
    }

    onScan() {
        this.ask({ cmd: 'scan', start: this.query.start, count: this.query.scanCount, block: this.query.block });
        this.blocks = [];
    }

    onRead(start = this.query.start) {
        this.query.start = Math.max(1, start);
        this.ask({ cmd: 'read', start: this.query.start, count: this.query.count });
    }

    onSelectBlock(block: ModbusBlock) {
        if (block.ok) {
            this.query.count = Math.min(block.count, this.area.bits ? 2000 : 125);
            this.onRead(block.start);
        }
    }

    private ask(node: any) {
        this.loading = true;
        this.error = '';
        this.hmiService.askDeviceBrowse(this.data.device.id, { modbusExplore: true, area: this.area.key, ...node });
    }

    /** full Modbus number of an address: 400001, 300010, 000005... */
    fullAddress(address: number, area = this.readArea): string {
        return String(area.base + address).padStart(6, '0');
    }

    bits(value: number): string {
        return value.toString(2).padStart(16, '0');
    }

    onSelectValue(address: number) {
        this.form.address = address;
    }

    /** value of the form address, decoded from the registers read (big endian, Modbus order) */
    get formValue(): string {
        const index = this.form.address - this.start;
        if (this.readArea.bits) {
            return index >= 0 && index < this.values.length ? String(this.values[index]) : '';
        }
        const words = this.form.bit >= 0 ? 1 : ModbusExploreComponent.WORDS[this.form.type];
        if (!words || index < 0 || index + words > this.values.length) {
            return '';
        }
        if (this.form.bit >= 0) {
            return String((this.values[index] >> this.form.bit) & 1);
        }
        const view = new DataView(new ArrayBuffer(4));
        view.setUint16(0, this.values[index]);
        if (words === 2) {
            view.setUint16(2, this.values[index + 1]);
        }
        switch (this.form.type) {
            case 'Int16': return String(view.getInt16(0));
            case 'UInt16': return String(view.getUint16(0));
            case 'Int32': return String(view.getInt32(0));
            case 'UInt32': return String(view.getUint32(0));
            case 'Float32': return String(+view.getFloat32(0).toPrecision(7));
            default: return '';
        }
    }

    onAddTag() {
        const name = (this.form.name || '').trim();
        this.formError = '';
        const used = (Object.values(this.data.device.tags || {}) as Tag[]).some(t => t.name === name) || this.pending.some(p => p.name === name);
        const bit = this.readArea.bits ? -1 : Number(this.form.bit);
        if (!name) {
            this.formError = 'device.s7explore-error-name';
        } else if (used) {
            this.formError = 'device.s7import-status-exists';
        } else if (!(this.form.address >= 1 && this.form.address <= 65536)) {
            this.formError = 'device.modbusexplore-error-address';
        } else if (bit > 15) {
            this.formError = 'device.modbusexplore-error-bit';
        } else {
            this.pending.push({
                name,
                type: this.readArea.bits ? 'Bool' : bit >= 0 ? 'UInt16' : this.form.type,
                memaddress: String(this.readArea.base).padStart(6, '0'),
                address: String(this.form.address),
                bit,
                label: this.fullAddress(this.form.address) + (bit >= 0 ? `.${bit}` : '')
            });
            this.form.name = '';
        }
    }

    onRemovePending(index: number) {
        this.pending.splice(index, 1);
    }

    onNoClick() {
        this.dialogRef.close();
    }

    onOkClick() {
        this.dialogRef.close(this.pending);
    }
}

export interface ModbusExploreData {
    device: Device;
}

export interface ModbusExploreVariable {
    name: string;
    type: string;
    /** FUXA Modbus memory: 000000, 100000, 300000, 400000 */
    memaddress: string;
    /** address from 1 */
    address: string;
    /** bit 0..15 of the register, -1: the whole value */
    bit: number;
    label: string;
}

interface ModbusArea {
    key: 'holding' | 'input' | 'coil' | 'discrete';
    label: string;
    base: number;
    bits: boolean;
}

interface ModbusBlock {
    start: number;
    count: number;
    ok: boolean;
    nonZero?: number;
    error?: string;
}
