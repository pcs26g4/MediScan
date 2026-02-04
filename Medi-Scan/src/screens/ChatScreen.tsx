import React, { useState, useRef, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    StatusBar,
    SafeAreaView,
    Alert,
    ImageBackground
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ChatService } from '../services/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

const CHAT_STORAGE_KEY = 'mediscan_chat_history';
const EXPIRATION_TIME = 24 * 60 * 60 * 1000; // 24 hours in ms

type Message = {
    id: string;
    text: string;
    sender: 'user' | 'bot';
    timestamp: number;
};

interface ChatScreenProps {
    onBack: () => void;
}

export default function ChatScreen({ onBack }: ChatScreenProps) {
    const [messages, setMessages] = useState<Message[]>([
        {
            id: 'welcome',
            text: "Hello! I'm MediBot, your AI health assistant. I can help interpret medical terms, explain lab results, or provide general wellness tips. How can I help you today?",
            sender: 'bot',
            timestamp: Date.now()
        }
    ]);
    const [inputText, setInputText] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [userEmail, setUserEmail] = useState<string>('');
    const flatListRef = useRef<FlatList>(null);

    // Load messages on mount
    useEffect(() => {
        const loadChat = async () => {
            try {
                // Get user email for RAG from userData object
                const storedUserData = await AsyncStorage.getItem('userData');
                if (storedUserData) {
                    const userData = JSON.parse(storedUserData);
                    if (userData && userData.email) {
                        setUserEmail(userData.email);
                    }
                }

                const storedChat = await AsyncStorage.getItem(CHAT_STORAGE_KEY);
                if (storedChat) {
                    const parsed = JSON.parse(storedChat);
                    const { history, startTime } = parsed;

                    if (startTime && (Date.now() - startTime < EXPIRATION_TIME)) {
                        setMessages(history);
                    } else {
                        // Expired - clear storage
                        await AsyncStorage.removeItem(CHAT_STORAGE_KEY);
                    }
                }
            } catch (e) {
                console.error('Failed to load chat history:', e);
            }
        };
        loadChat();
    }, []);

    // Save messages whenever they change
    useEffect(() => {
        const saveChat = async () => {
            try {
                if (messages.length > 1) { // Don't save if it's just the welcome message
                    // Use the timestamp of the first user message or first message as startTime
                    const startTime = messages[0].timestamp;
                    await AsyncStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify({
                        history: messages,
                        startTime: startTime
                    }));
                }
            } catch (e) {
                console.error('Failed to save chat history:', e);
            }
        };
        saveChat();
    }, [messages]);

    const sendMessage = async () => {
        if (!inputText.trim() || isLoading) return;

        const userMsg: Message = {
            id: Date.now().toString(),
            text: inputText.trim(),
            sender: 'user',
            timestamp: Date.now()
        };

        setMessages(prev => [...prev, userMsg]);
        setInputText('');
        setIsLoading(true);

        try {
            // Prepare history for API
            // Limit to last 10 turns to save context window tokens
            // Format history for Gemini
            const history = messages.slice(-20).map(m => ({
                role: m.sender === 'user' ? 'user' : 'model',
                parts: [{ text: m.text }]
            }));

            // Add current message
            // Note: The API call logic handles current message separately from history usually, 
            // but our backend expects 'history' to be previous context. 
            // Ideally we shouldn't send the just-added user message in 'history' if we send it as 'message' arg.
            // Checking api.ts -> yes, it sends { message, history }. So history should NOT include the current message.

            const response = await ChatService.sendMessage(userMsg.text, history, userEmail);

            const botMsg: Message = {
                id: (Date.now() + 1).toString(),
                text: response.response,
                sender: 'bot',
                timestamp: Date.now()
            };

            setMessages(prev => [...prev, botMsg]);
        } catch (error) {
            const errorMsg: Message = {
                id: (Date.now() + 1).toString(),
                text: "I'm having trouble connecting to the server. Please check your internet connection and try again.",
                sender: 'bot',
                timestamp: Date.now()
            };
            setMessages(prev => [...prev, errorMsg]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        setTimeout(() => {
            flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
    }, [messages]);

    const renderItem = ({ item }: { item: Message }) => {
        const isUser = item.sender === 'user';
        return (
            <View style={[
                styles.messageBubble,
                isUser ? styles.userBubble : styles.botBubble
            ]}>
                {!isUser && (
                    <View style={styles.botIconConfig}>
                        <Ionicons name="medical" size={12} color="#FFFFFF" />
                    </View>
                )}
                <Text style={[styles.messageText, isUser ? styles.userText : styles.botText]}>
                    {item.text}
                </Text>
            </View>
        );
    };

    return (
        <ImageBackground
            source={require('../../assets/chatbot_bg.png')}
            style={styles.container}
            imageStyle={styles.backgroundImageStyle}
        >
            <View style={styles.overlay} />
            <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

            {/* Header */}
            <View style={[styles.header, { paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 20) + 10 : 20 }]}>
                <TouchableOpacity onPress={onBack} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color="#20B2AA" />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle}>MediBot</Text>
                    <View style={styles.onlineIndicator}>
                        <View style={styles.dot} />
                        <Text style={styles.onlineText}>AI Assistant</Text>
                    </View>
                </View>
                <TouchableOpacity
                    style={styles.infoButton}
                    onPress={() => {
                        Alert.alert(
                            "About MediBot",
                            "MediBot is an AI assistant designed to help you understand health information, interpret medical terms, and provide general wellness advice.\n\nIMPORTANT: MediBot is NOT a doctor. The information provided is for educational purposes and should not replace professional medical advice, diagnosis, or treatment.",
                            [{ text: "OK" }]
                        );
                    }}
                >
                    <Ionicons name="information-circle-outline" size={24} color="#20B2AA" />
                </TouchableOpacity>
            </View>

            <View style={styles.disclaimerBanner}>
                <Text style={styles.disclaimerText}>MediBot is an AI. Medical advice should be verified by a doctor.</Text>
            </View>

            <View style={styles.chatContainer}>
                <FlatList
                    ref={flatListRef}
                    data={messages}
                    renderItem={renderItem}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                />
            </View>

            {isLoading && (
                <View style={styles.typingContainer}>
                    <Text style={styles.typingText}>MediBot is typing...</Text>
                </View>
            )}

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
            >
                <View style={styles.inputContainer}>
                    <TextInput
                        style={styles.input}
                        value={inputText}
                        onChangeText={setInputText}
                        placeholder="Ask a health question..."
                        placeholderTextColor="#95A5A6"
                        multiline
                        maxLength={500}
                    />
                    <TouchableOpacity
                        style={[styles.sendButton, (!inputText.trim() || isLoading) && styles.disabledSend]}
                        onPress={sendMessage}
                        disabled={!inputText.trim() || isLoading}
                    >
                        {isLoading ? (
                            <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                            <Ionicons name="send" size={20} color="#FFFFFF" />
                        )}
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </ImageBackground>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F5F7FA',
    },
    chatContainer: {
        flex: 1,
    },
    backgroundImageStyle: {
        opacity: 0.40, // Slightly more visible for full screen
        resizeMode: 'cover', // Cover entire screen for better "suit the screen" feel
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(255, 255, 255, 0.65)', // White semi-transparent overlay
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingBottom: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.9)', // Semi-transparent header
        borderBottomWidth: 1,
        borderBottomColor: '#E0E0E0',
        justifyContent: 'space-between',
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        zIndex: 10
    },
    // ...
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        paddingBottom: Platform.OS === 'android' ? 40 : 25,
        backgroundColor: 'rgba(255, 255, 255, 0.9)', // Semi-transparent input area
        borderTopWidth: 1,
        borderTopColor: '#E0E0E0',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
    },
    backButton: {
        padding: 8,
    },
    infoButton: {
        padding: 8,
    },
    headerTitleContainer: {
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#2C3E50',
    },
    onlineIndicator: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 2
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#2ECC71',
        marginRight: 4
    },
    onlineText: {
        fontSize: 10,
        color: '#7F8C8D',
        fontWeight: '500'
    },
    disclaimerBanner: {
        backgroundColor: '#FFF9C4',
        padding: 8,
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#F0E68C'
    },
    disclaimerText: {
        fontSize: 11,
        color: '#FBC02D',
        fontWeight: '600',
        textAlign: 'center'
    },
    listContent: {
        padding: 16,
        paddingBottom: 20
    },
    messageBubble: {
        maxWidth: '80%',
        padding: 12,
        borderRadius: 16,
        marginBottom: 12,
    },
    userBubble: {
        alignSelf: 'flex-end',
        backgroundColor: '#20B2AA',
        borderBottomRightRadius: 2,
    },
    botBubble: {
        alignSelf: 'flex-start',
        backgroundColor: '#FFFFFF',
        borderBottomLeftRadius: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
        marginLeft: 8 // Space for icon overlap if needed, but we put icon inside for now
    },
    userText: {
        color: '#FFFFFF',
        fontSize: 16,
    },
    botText: {
        color: '#2C3E50',
        fontSize: 16,
        lineHeight: 22
    },
    botIconConfig: {
        position: 'absolute',
        top: -10,
        left: -10,
        backgroundColor: '#20B2AA',
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#F5F7FA'
    },
    typingContainer: {
        padding: 10,
        marginLeft: 16
    },
    typingText: {
        color: '#95A5A6',
        fontSize: 12,
        fontStyle: 'italic'
    },

    input: {
        flex: 1,
        backgroundColor: '#F0F2F5',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 10,
        maxHeight: 100,
        fontSize: 16,
        color: '#2C3E50',
        marginRight: 10
    },
    sendButton: {
        backgroundColor: '#20B2AA',
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center'
    },
    disabledSend: {
        backgroundColor: '#BDC3C7'
    },
    messageText: {
        fontSize: 16,
        color: '#333'
    }
});
