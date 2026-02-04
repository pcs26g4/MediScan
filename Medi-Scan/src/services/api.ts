import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Use LAN IP for better connectivity on both Emulator and Physical Device
const LAN_IP = '192.168.1.10';
// const LAN_IP = '192.168.29.195';

// If you are using a tunnel (like localtunnel or ngrok), paste the URL here:
const TUNNEL_URL = ''; // e.g., 'https://your-url.loca.lt'

export const BASE_URL = TUNNEL_URL || `http://${LAN_IP}:8000`;

console.log('API config:', { BASE_URL, OS: Platform.OS });

const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Bypass-Tunnel-Reminder': 'true',
  },
  timeout: 120000,
});

// Response interceptor to handle token refresh on 401 key
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Check if error is 401 and we haven't retried yet and it's not the refresh endpoint itself
    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.url?.includes('/auth/refresh')) {
      originalRequest._retry = true;
      try {
        const refreshToken = await AsyncStorage.getItem('userRefreshToken');
        if (refreshToken) {
          // Use a separate axios instance or raw axios to avoid interceptor loop
          const response = await axios.post(`${BASE_URL}/auth/refresh`, { refresh_token: refreshToken });
          const { access_token } = response.data;

          await setAuthToken(access_token);
          originalRequest.headers['Authorization'] = `Bearer ${access_token}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        console.error('Token refresh failed:', refreshError);
        await setAuthToken(''); // Clear token
        // Ideally redirect to login
      }
    }
    return Promise.reject(error);
  }
);

export const setAuthToken = async (token: string) => {
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    await AsyncStorage.setItem('userToken', token);
  } else {
    delete api.defaults.headers.common['Authorization'];
    await AsyncStorage.removeItem('userToken');
    await AsyncStorage.removeItem('userRefreshToken');
  }
};

export const AuthService = {
  login: async (email: string) => {
    try {
      const response = await api.get(`/users/${encodeURIComponent(email)}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  requestOtp: async (email: string, name?: string) => {
    try {
      let url = `/auth/request-otp?email=${encodeURIComponent(email)}`;
      if (name) url += `&name=${encodeURIComponent(name)}`;
      const response = await api.post(url);
      return response.data;
    } catch (error) {
      console.error('Request OTP error:', error);
      throw error;
    }
  },

  verifyOtp: async (email: string, otpCode: string, name?: string) => {
    try {
      let url = `/auth/verify-otp?email=${encodeURIComponent(email)}&otp_code=${otpCode}`;
      if (name) url += `&name=${encodeURIComponent(name)}`;

      const response = await api.post(url);

      // Auto-handle tokens if present
      if (response.data.access_token) {
        await setAuthToken(response.data.access_token);
      }
      if (response.data.refresh_token) {
        await AsyncStorage.setItem('userRefreshToken', response.data.refresh_token);
      }

      return response.data;
    } catch (error) {
      console.error('Verify OTP error:', error);
      throw error;
    }
  },

  updateUser: async (email: string, data: any) => {
    try {
      const response = await api.put(`/users/${encodeURIComponent(email)}`, data);
      return response.data;
    } catch (error) {
      console.error('Update user error:', error);
      throw error;
    }
  },

  deleteAccount: async (email: string) => {
    try {
      const response = await api.delete(`/users/${encodeURIComponent(email)}`);
      return response.data;
    } catch (error) {
      console.error('Delete account error:', error);
      throw error;
    }
  },

  notifyEmergency: async (data: { userName: string; medicineName: string; emergencyEmail: string; latitude?: number; longitude?: number }) => {
    try {
      const response = await api.post('/auth/notify-emergency', null, {
        params: {
          user_name: data.userName,
          medicine_name: data.medicineName,
          emergency_email: data.emergencyEmail,
          latitude: data.latitude,
          longitude: data.longitude
        }
      });
      return response.data;
    } catch (error) {
      console.error('Notify emergency error:', error);
      // Don't throw, just log, so the app doesn't crash on background sync
      return { success: false };
    }
  }
};

export const ProfileService = {
  uploadProfileImage: async (email: string, uri: string) => {
    try {
      const formData = new FormData();
      const filename = uri.split('/').pop() || 'profile.jpg';
      const match = /\.(\w+)$/.exec(filename);
      const type = match ? `image/${match[1]}` : `image/jpeg`;

      formData.append('file', {
        uri: Platform.OS === 'ios' ? uri.replace('file://', '') : uri,
        name: filename,
        type,
      } as any);

      const response = await api.post(`/users/${encodeURIComponent(email)}/profile-image`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error) {
      console.error('Profile image upload error:', error);
      throw error;
    }
  }
};

export const ScanService = {
  analyzePrescription: async (uri: string) => {
    const formData = new FormData();
    const filename = uri.split('/').pop();
    const match = /\.(\w+)$/.exec(filename || '');
    const type = match ? `image/${match[1]}` : 'image/jpeg';

    formData.append('file', { uri, name: filename, type } as any);

    console.log('Analyzing prescription at:', `${BASE_URL}/scan/prescription/analyze`);

    try {
      const response = await api.post('/scan/prescription/analyze', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 300000,
      });
      return response.data;
    } catch (error) {
      console.error('Prescription analysis error:', error);
      throw error;
    }
  },

  confirmPrescription: async (data: {
    userId: string;
    tempFilePath: string;
    doctorName: string;
    hospitalName: string;
    patientName: string;
    patientAge?: number;
    medicines: any[];
  }) => {
    const formData = new FormData();
    formData.append('user_id', data.userId);
    formData.append('temp_file_path', data.tempFilePath);
    formData.append('doctor_name', data.doctorName);
    formData.append('hospital_name', data.hospitalName);
    formData.append('patient_name', data.patientName);
    if (data.patientAge) formData.append('patient_age', data.patientAge.toString());
    formData.append('medicines_json', JSON.stringify(data.medicines));

    try {
      const response = await api.post('/scan/prescription/confirm', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error) {
      console.error('Prescription confirmation error:', error);
      throw error;
    }
  },

  discardPrescription: async (tempFilePath: string) => {
    const formData = new FormData();
    formData.append('temp_file_path', tempFilePath);

    try {
      const response = await api.post('/scan/prescription/discard', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error) {
      console.error('Prescription discard error:', error);
      throw error;
    }
  },

  uploadPrescription: async (uri: string, userId: string) => {
    // Keep for backward compatibility but redirect to analyze if needed
    return ScanService.analyzePrescription(uri);
  },

  uploadBloodTest: async (uri: string, userId: string, name?: string, mimeType?: string) => {
    const formData = new FormData();
    const filename = name || uri.split('/').pop() || 'upload.jpg';

    let type = mimeType;
    if (!type) {
      const match = /\.(\w+)$/.exec(filename);
      type = match ? `image/${match[1]}` : 'image/jpeg';
    }

    // Fix PDF mime type if it was guessed as image/pdf
    if (type === 'image/pdf' || filename.toLowerCase().endsWith('.pdf')) {
      type = 'application/pdf';
    }

    formData.append('file', { uri, name: filename, type } as any);
    if (userId) formData.append('user_id', userId);

    try {
      const response = await api.post('/scan/blood-test', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error) {
      console.error('Blood test upload error:', error);
      throw error;
    }
  },
};

export const HistoryService = {
  getMedicalHistory: async (email: string) => {
    try {
      const response = await api.get(`/users/${encodeURIComponent(email)}/medical-history`);
      return response.data;
    } catch (error) {
      console.error('History fetch error:', error);
      throw error;
    }
  },

  deleteMedicalRecord: async (documentId: string) => {
    try {
      const response = await api.delete(`/documents/${documentId}`);
      return response.data;
    } catch (error) {
      console.error('Record deletion error:', error);
      throw error;
    }
  },
  dismissPrescription: async (documentId: string) => {
    try {
      const response = await api.post(`/documents/${documentId}/dismiss`);
      return response.data;
    } catch (error) {
      console.error('Prescription dismissal error:', error);
      throw error;
    }
  }
};

export const MedicineService = {
  deleteMedicine: async (id: string) => {
    try {
      const response = await api.delete(`/medicines/${id}`);
      return response.data;
    } catch (error) {
      console.error('Medicine deletion error:', error);
      throw error;
    }
  },
  takeMedicine: async (id: string, date: string) => {
    try {
      const response = await api.post(`/medicines/${id}/take?date=${date}`);
      return response.data;
    } catch (error) {
      console.error('Medicine take error:', error);
      throw error;
    }
  },
  updateMedicine: async (id: string, data: any) => {
    try {
      const response = await api.put(`/medicines/${id}`, data);
      return response.data;
    } catch (error) {
      console.error('Medicine update error:', error);
      throw error;
    }
  },
  addManualMedicine: async (email: string, data: any) => {
    try {
      const response = await api.post(`/users/${encodeURIComponent(email)}/medicines`, data);
      return response.data;
    } catch (error) {
      console.error('Add manual medicine error:', error);
      throw error;
    }
  }
};

export const ChatService = {
  sendMessage: async (message: string, history: any[], email: string) => {
    try {
      const response = await api.post('/chat', { message, history, email });
      return response.data;
    } catch (error) {
      console.error('Chat error:', error);
      throw error;
    }
  }
};

export default api;
