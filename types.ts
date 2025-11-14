
export interface ColorInfo {
    name: string;
    hex: string;
}

export interface GenerationResponse {
    palette: ColorInfo[];
    identityExplanation: string;
    mockups: string[];
}

export interface SavedPalette {
    id: number;
    created_at: string;
    palette_data: GenerationResponse;
}
